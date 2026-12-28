// First person: the view from inside the helmet. The head levels itself against the lean and looks into the bend.
import { THREE } from './gfx.js?v=car4';
import { clamp, damp, smooth } from './math.js?v=car4';
const P = new THREE.Vector3();
export function makeCockpit(rider) {
  const s = { yaw: 0, roll: 0, pitch: 0, fov: 81, bob: 0, vy: 0, y: 0 };
  return { s,
    update(cam, dt, p, { snap, shake = 0, time = 0, rough = 0, tilt = null, turn = 0, peek = 0 }) {
      const v = Math.abs(p.v), port = cam.aspect < 0.8, yaw = clamp(-p.kappa * clamp(v, 0, 20) * 0.1, -0.1, 0.1) * (p.air ? 0.3 : 1), k = snap ? 1e3 : 1; s.yaw = damp(s.yaw, yaw, 4.5 * k, dt || 0.016); s.roll = damp(s.roll, p.lean * 0.52, 9 * k, dt || 0.016);
      s.pitch = damp(s.pitch, (tilt ?? -0.305) - clamp(Math.sin(p.pitch), -0.5, 0.5) * -(0.72 - Math.min(0.42, Math.abs(p.trick || 0))) - clamp(-p.acc * 0.006, 0, 0.05) + smooth(16, 34, v) * 0.05, 7 * k, dt || 0.016); s.fov = damp(s.fov, (port ? 90 : 81) + smooth(6, 38, v) * 8, 3 * k, dt || 0.016);
      rider.eye(P); const sh = shake * shake * 0.12, n = time * 38; cam.position.copy(P); if (peek) { cam.position.x += Math.cos(p.h) * 0.3 * peek; cam.position.z -= Math.sin(p.h) * 0.3 * peek; cam.position.y += 0.1 * peek; } /* a passenger looks past the shoulder in front */ cam.position.y += Math.sin(n * 1.3) * sh + Math.sin(n * 0.83) * rough * 0.6; cam.position.x += Math.sin(n) * sh;
      cam.rotation.order = 'YXZ'; cam.rotation.set(s.pitch, p.h + Math.PI + s.yaw + turn, -s.roll); if (Math.abs(cam.fov - s.fov) > 0.02) { cam.fov = s.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    } };
}
