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

export function reachTwoJointChain(start, middle, end, target, bendGuide) {
  const origin = start.getWorldPosition(new Vector3());
  const middleCurrent = middle.getWorldPosition(new Vector3());
  const endCurrent = end.getWorldPosition(new Vector3());
  const firstLength = origin.distanceTo(middleCurrent);
  const secondLength = middleCurrent.distanceTo(endCurrent);
  const axis = target.clone().sub(origin);
  const gap = MathUtils.clamp(axis.length(), Math.abs(firstLength - secondLength) + .001,
    firstLength + secondLength - .001);
  axis.normalize();
  const along = (firstLength ** 2 + gap ** 2 - secondLength ** 2) / (2 * gap);
  const perpendicular = Math.sqrt(Math.max(0, firstLength ** 2 - along ** 2));
  const outward = bendGuide.clone().sub(origin);
  outward.addScaledVector(axis, -outward.dot(axis)).normalize();
  const destination = origin.clone().addScaledVector(axis, along).addScaledVector(outward, perpendicular);
  const reachableTarget = origin.clone().addScaledVector(axis, gap);
  aimChild(start, middle, destination);
  aimChild(middle, end, reachableTarget);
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
    reachTwoJointChain(shoulder, elbow, wrist, wristTarget, elbowGuide);
  }
}
