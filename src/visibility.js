// Floor groups stay in the scene so their occlusion meshes still write depth.
// Wire drawings hide in the solid mode; textured surfaces hide in the wire mode.
export function applyVisualVisibility(root, show, realMode = false) {
  root.visible = true;
  root.traverse((obj) => {
    const data = obj.userData;
    if (!data || !data.visual) return;
    if (data.kind === 'wire') obj.visible = show && !realMode;
    else if (data.kind === 'solid') obj.visible = show && realMode;
    // Opaque style-matched surfaces (side gates / hut door): always shown when floor is on.
    else if (data.kind === 'surface') obj.visible = show;
    // Outdoor yard / ladder / bridge: real mode only.
    else if (data.kind === 'outdoor') obj.visible = show && realMode;
    // Invisible pick volumes stay clickable even when that floor's look is filtered out.
    else if (data.kind === 'pick') obj.visible = true;
    else obj.visible = show;
  });
}
