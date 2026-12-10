"""韩明珠语音的美化和风格化（Pedalboard）。想调味道，改下面 STYLE / CLIPS 里的数字，再跑一次：
   uv run --no-project --python 3.12 --with pedalboard --with pyloudnorm python tools/voice_fx.py
干声在 voice-src/（不上传 GitHub），成品写到 assets/voice/。"""
import sys, numpy as np, pyloudnorm as pl
from pathlib import Path
from pedalboard import (Pedalboard, HighpassFilter, LowpassFilter, LowShelfFilter, HighShelfFilter, PeakFilter,
                        Compressor, Reverb, Chorus, Delay, Bitcrush, PitchShift, Gain)
from pedalboard.io import AudioFile
ROOT = Path(__file__).resolve().parent.parent
SRC, OUT, SR = ROOT / 'voice-src', ROOT / 'assets/voice', 44100

# ---- 美化：每一段都过。去低频轰隆 → 去闷 → 提清晰度 → 提空气感 → 压平音量 ----
def clean(mud=-4.0, presence=3.0, air=5.0):
    return [HighpassFilter(90), PeakFilter(330, mud, 0.9), PeakFilter(3200, presence, 0.8), HighShelfFilter(7500, air, 0.7),
            Compressor(-22, 3.0, 4, 120), Compressor(-12, 4.0, 1, 60)]

# ---- 风格：混在干声旁边的“湿”声，dry 是干声比例 ----
STYLE = {
  'cyber':  dict(wet=[HighpassFilter(250), Chorus(rate_hz=0.8, depth=0.18, centre_delay_ms=9, feedback=0, mix=1.0), Delay(0.11, 0.18, 1.0), HighShelfFilter(5000, 4)], mix=0.20),   # 一点全息叠影，字还是清楚的
  'real':   dict(wet=[HighpassFilter(200), Reverb(0.12, 0.7, 1.0, 0.0, 0.7)], mix=0.07),                                                  # 小房间，像她就坐旁边
  'mind':   dict(wet=[HighpassFilter(300), Delay(0.19, 0.35, 1.0), Reverb(0.6, 0.5, 1.0, 0.0, 1.0)], mix=0.30),                          # 脑内开会
  'stage':  dict(wet=[HighpassFilter(250), Delay(0.085, 0.1, 1.0), Reverb(0.45, 0.45, 1.0, 0.0, 1.0)], mix=0.20),                        # 说书的小剧场
  'ktv':    dict(wet=[HighpassFilter(250), Delay(0.23, 0.28, 1.0), Reverb(0.75, 0.4, 1.0, 0.0, 1.0)], mix=0.30),                         # KTV 包房
  'sys':    dict(wet=[HighpassFilter(350), Bitcrush(7), Chorus(rate_hz=1.6, depth=0.25, centre_delay_ms=7, feedback=0.1, mix=1.0), Delay(0.045, 0.25, 1.0)], mix=0.32, pitch=1.5, ding=True, post=[PeakFilter(1800, 2.5, 0.8)]),   # 小机器人：略升调、一点电子颗粒，前面带“叮咚”
  'radio':  dict(wet=[HighpassFilter(200), Reverb(0.25, 0.6, 1.0, 0.0, 0.8)], mix=0.08, post=[LowShelfFilter(180, 2.5, 0.7)]),            # 深夜电台，贴近、偏暖
}
# 成品名: (干声, 风格, 尾巴留多长秒, 美化参数)
CLIPS = {
  'zheergen_cyber': ('real/vo_m01_zheergen', 'cyber', .5, {'air': 3.5}), 'zheergen_2036': ('real/vo_m01_zheergen', 'real', .3, {'air': 3.5}),
  'deyun_cyber': ('real/vo_m02_deyun', 'stage', .7, {}),       'deyun_2036': ('real/vo_m02_deyun', 'stage', .7, {}),
  'orange_cyber': ('real/vo_m03_orange', 'cyber', .5, {'air': 6}), 'orange_2036': ('real/vo_m03_orange', 'real', .3, {'air': 6}),
  'sailor': ('real/vo_m03_sailor', 'cyber', .5, {'air': 3.5}),           'singing': ('real/vo_m04_weather', 'ktv', 1.6, {'presence': 2, 'cut': 9.2}),
  'review': ('real/vo_m04_review', 'mind', 1.2, {'air': 6}),   'ending': ('real/vo_ending_cta', 'radio', .6, {'mud': -3, 'air': 6}),
}
# 生成的台词：voice-src/ai、voice-src/sys 里有什么就加工什么
AI_STYLE = {'cloud': 'cyber', 'cheese': 'real'}
for f in sorted((SRC / 'ai').glob('*.wav')):
    st = AI_STYLE.get(f.stem, 'cyber' if f.stem.endswith('cyber') else 'radio' if f.stem.startswith('real') else 'real')
    CLIPS[f'ai/{f.stem}'] = (f'ai/{f.stem}', st, .4, {'air': 3.5})
for f in sorted((SRC / 'sys').glob('*.wav')): CLIPS[f'sys/{f.stem}'] = (f'sys/{f.stem}', 'sys', .35, {'mud': -5, 'air': 3})

def ding():
    t = np.arange(int(.42 * SR)) / SR; y = np.zeros_like(t)
    for f0, t0 in ((1318.5, 0), (1975.5, .11)):
        u = np.clip(t - t0, 0, None); y += (t >= t0) * np.exp(-u * 13) * (np.sin(2 * np.pi * f0 * u) + .35 * np.sin(2 * np.pi * f0 * 2 * u) + .12 * np.sin(2 * np.pi * f0 * 3 * u))
    return (y * .16 * np.minimum(1, (t[-1] - t) / .03)).astype(np.float32)

def load(p):
    with AudioFile(str(p)).resampled_to(SR) as f: x = f.read(f.frames)
    return x.mean(0, keepdims=True).astype(np.float32)
def trim(x, pad=.05):
    n = int(SR * .01); r = np.sqrt([np.mean(x[0, i:i+n] ** 2) for i in range(0, x.shape[1] - n, n)]); on = np.where(r > max(.008, r.max() * .035))[0]
    a, b = max(0, on[0] * n - int(pad * SR)), min(x.shape[1], (on[-1] + 1) * n + int(.12 * SR)); y = x[:, a:b].copy()
    k = int(.008 * SR); y[:, :k] *= np.linspace(0, 1, k); y[:, -k * 4:] *= np.linspace(1, 0, k * 4); return y
def master(y, lufs=-14.5, peak=-1.5):
    top = 10 ** (peak / 20)
    for _ in range(3):                                    # 调到统一响度，再把冒头的峰值平滑压下去
        y = y * 10 ** ((lufs - pl.Meter(SR).integrated_loudness(y.T)) / 20)
        n = 220; e = np.abs(y).max(0); e = np.pad(e, (0, -len(e) % n)).reshape(-1, n).max(1)
        e = np.max([np.roll(np.pad(e, 2), k)[2:-2] for k in (-1, 0, 1)], 0); g = np.minimum(1, top / (e + 1e-9))
        for i in range(1, len(g)): g[i] = min(g[i], g[i - 1] + .06)          # 慢慢放开
        y = y * np.interp(np.arange(y.shape[1]), np.arange(len(g)) * n + n / 2, g)
    return np.clip(y, -top, top).astype(np.float32)
def save(name, y):
    with AudioFile(str(OUT / f'{name}.mp3'), 'w', SR, y.shape[0], quality=128) as f: f.write(y)
def render(name, src, style, tail, kw):
    kw = dict(kw); x = trim(load(next(SRC.glob(src + '.*')))[:, :int(kw.pop('cut', 999) * SR)]); x = np.pad(x, ((0, 0), (0, int(tail * SR))))
    x = x * 10 ** ((-20 - pl.Meter(SR).integrated_loudness(x.T)) / 20)
    s = STYLE[style]
    if s.get('pitch'): x = Pedalboard([PitchShift(s['pitch'])])(x, SR)
    d = np.repeat(Pedalboard(clean(**kw))(x, SR), 2, 0); w = Pedalboard(s['wet'])(d, SR, reset=True)
    y = d + w * s['mix']
    y = Pedalboard(s.get('post', []) or [Gain(0)])(y, SR); k = int(min(tail, .4) * SR); y[:, -k:] *= np.linspace(1, 0, k) ** 1.5
    if s.get('ding'): b = ding(); y = np.pad(y, ((0, 0), (int(.30 * SR), 0))); y[:, :len(b)] += b
    y = master(y); (OUT / name).parent.mkdir(parents=True, exist_ok=True); save(name, y); return y
if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for n, c in CLIPS.items():
        if len(sys.argv) > 1 and n not in sys.argv[1:]: continue
        y = render(n, *c); m = y.mean(0); S = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2; fr = np.fft.rfftfreq(len(m), 1 / SR); t = S.sum()
        b = [10 * np.log10(S[(fr >= a) & (fr < z)].sum() / t) for a, z in ((120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 7000), (7000, 11000))]
        print(f"{n:16s}{y.shape[1]/SR:6.2f}s  LUFS {pl.Meter(SR).integrated_loudness(y.T):.1f}  peak {20*np.log10(np.abs(y).max()):.1f} ", ' '.join('%4.0f' % v for v in b))
