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
