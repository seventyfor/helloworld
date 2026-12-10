// Floor groups stay in the scene so their occlusion meshes still write depth.
// Wire drawings hide in the solid mode; textured surfaces hide in the wire mode.
export function applyVisualVisibility(root, show, realMode = false) {
  root.visible = true;
  root.traverse((obj) => {
    const data = obj.userData;
    if (!data || !data.visual) return;
    if (data.kind === 'wire') obj.visible = show && !realMode;
    else if (data.kind === 'solid') obj.visible = show && realMode;
    // Outdoor yard / ladder / bridge stay visible in wire and real modes.
    else if (data.kind === 'outdoor') obj.visible = show;
    // Invisible pick volumes stay clickable even when that floor's look is filtered out.
    else if (data.kind === 'pick') obj.visible = true;
    else obj.visible = show;
  });
}
