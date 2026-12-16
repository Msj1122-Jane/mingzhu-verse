/* 真模型（.glb）加载：首页和拆盒页共用。统一缩放到高 2、脚踩 y=0、脸朝 +Z。 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
export async function loadModel(def, wait = 20000) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('超时')), wait); });
  const gltf = await Promise.race([loader.loadAsync(def.model), late]).finally(() => clearTimeout(timer));
  const root = new THREE.Group(), model = gltf.scene;
  model.rotation.y = def.modelRotY || 0;      // 有的模型脸不朝 +Z，在 config 里填角度转正
  const box = new THREE.Box3().setFromObject(model);
  model.scale.setScalar(2 / Math.max(box.getSize(new THREE.Vector3()).y, 0.0001));
  box.setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box.min.y, -c.z);
  // 双面渲染：模型表面有小破洞时，不会透出背景
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material.side = THREE.DoubleSide; } });
  root.add(model);
  let mixer = null;
  if (gltf.animations?.length) { mixer = new THREE.AnimationMixer(model); mixer.clipAction(gltf.animations[0]).play(); }
  return { root, tick: (t, dt) => mixer?.update(dt) };
}

/* 模型没下载下来时的替身：同一个模型拍的立绘，始终朝着镜头。 */
export async function loadStandee(def) {
  const map = await new THREE.TextureLoader().loadAsync(`assets/img/face/${def.id}-full.webp?v=31`);
  map.colorSpace = THREE.SRGBColorSpace;
  const root = new THREE.Group();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.2446, 2.8058), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  plane.position.y = 1.25;
  const at = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  root.add(plane);
  return { root, tick() {}, face(camera) {
    root.getWorldPosition(at);
    turn.setFromAxisAngle(up, Math.atan2(camera.position.x - at.x, camera.position.z - at.z));
    plane.quaternion.copy(root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn));
  } };
}
