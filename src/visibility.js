// Floor groups stay in the scene so their occlusion meshes still write depth.
// Only objects tagged userData.visual are hidden with the floor filter.
export function applyVisualVisibility(root, show) {
  root.visible = true;
  root.traverse((obj) => {
    if (obj.userData && obj.userData.visual) obj.visible = show;
  });
}
