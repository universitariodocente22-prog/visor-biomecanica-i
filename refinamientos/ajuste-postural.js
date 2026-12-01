import { MathUtils, Quaternion, Vector3 } from 'three';

export const barbellWeightLength = .22;

function aimChild(bone, child, target) {
  const center = bone.getWorldPosition(new Vector3());
  const from = child.getWorldPosition(new Vector3()).sub(center).normalize();
  const to = target.clone().sub(center).normalize();
  const swing = new Quaternion().setFromUnitVectors(from, to);
  const parent = bone.parent.getWorldQuaternion(new Quaternion()).invert();
  const world = bone.getWorldQuaternion(new Quaternion());
  bone.quaternion.copy(parent.multiply(swing).multiply(world));
  bone.updateWorldMatrix(false, true);
}

export function reachWrist(shoulder, elbow, wrist, target, elbowGuide) {
  const origin = shoulder.getWorldPosition(new Vector3());
  const elbowCurrent = elbow.getWorldPosition(new Vector3());
  const wristCurrent = wrist.getWorldPosition(new Vector3());
  const upperLength = origin.distanceTo(elbowCurrent);
  const forearmLength = elbowCurrent.distanceTo(wristCurrent);
  const axis = target.clone().sub(origin);
  const gap = MathUtils.clamp(axis.length(), Math.abs(upperLength - forearmLength) + .001,
    upperLength + forearmLength - .001);
  axis.normalize();
  const along = (upperLength ** 2 + gap ** 2 - forearmLength ** 2) / (2 * gap);
  const perpendicular = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
  const outward = elbowGuide.clone().sub(origin);
  outward.addScaledVector(axis, -outward.dot(axis)).normalize();
  const destination = origin.clone().addScaledVector(axis, along).addScaledVector(outward, perpendicular);
  const grip = origin.clone().addScaledVector(axis, gap);
  aimChild(shoulder, elbow, destination);
  aimChild(elbow, wrist, grip);
}

export function placeBarbell(root, load, shoulders) {
  const [right, left] = shoulders;
  const midpoint = right.getWorldPosition(new Vector3()).lerp(left.getWorldPosition(new Vector3()), .5);
  const height = root.worldToLocal(midpoint);
  load.barbell.position.copy(height).add(new Vector3(0, -.027, -.085));
  load.force.position.copy(load.barbell.position).add(new Vector3(0, barbellWeightLength, 0));
  return load.barbell.position;
}

export function holdBarbell(root, pairs, position) {
  for (const [index, [shoulder, elbow, wrist]] of pairs.entries()) {
    const side = index === 0 ? -1 : 1;
    const wristTarget = root.localToWorld(position.clone().add(new Vector3(side * .397, -.051, -.004)));
    const elbowGuide = root.localToWorld(position.clone().add(new Vector3(side * .46, -.26, -.20)));
    reachWrist(shoulder, elbow, wrist, wristTarget, elbowGuide);
  }
}
