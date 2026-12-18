import * as T from 'three'

// Blender exports one primitive per material. The opaque surfaces on a
// single rig node can share a draw, including in the shadow passes. Bake
// linear base colour + paint weight, roughness and metalness per vertex.
const separate = new Set(['Port', 'Starboard', 'Beacon', 'Burner', 'Canopy'])
const ink = new T.Color('#1a2a3e')
const pale = new T.Color(0xe4f0ff).multiplyScalar(0.215)
const black = new T.Color(0)
const coats = { Paint: 1, Shade: 0.551, Tint: 0.785 }

function counts(parts) {
  let vertices = 0,
    indices = 0
  for (const p of parts) {
    vertices += p.geometry.attributes.position.count
    indices += p.geometry.index.count
  }
  return { vertices, indices }
}

export function packSkins(root) {
  for (const group of root.children) {
    if (!group.isGroup || group.name.includes('_Prop')) continue
    const parts = group.children.filter((p) => p.isMesh && !separate.has(p.material.name))
    if (parts.length < 2) continue
    const { vertices, indices } = counts(parts)
    const geometry = new T.BufferGeometry()
    const position = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
    const normal = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
    const swatch = new T.BufferAttribute(new Uint16Array(vertices * 4), 4, true)
    const finish = new T.BufferAttribute(new Uint8Array(vertices * 2), 2, true)
    const index = vertices < 65535 ? new Uint16Array(indices) : new Uint32Array(indices)
    let first = 0,
      cursor = 0
    for (const node of parts) {
      const g = node.geometry,
        mat = node.material,
        name = mat.name
      const weight = coats[name] || 0
      const color = weight ? (name === 'Tint' ? pale : black) : name === 'Ink' ? ink : mat.color
      const metal = name === 'Aluminium' ? 0.46 : name === 'Paint' ? 0.18 : mat.metalness
      const xyz = g.attributes.position
      for (let j = 0; j < xyz.count; j++) {
        const i = first + j
        position.copyAt(i, xyz, j)
        normal.copyAt(i, g.attributes.normal, j)
        swatch.setXYZW(i, color.r, color.g, color.b, weight)
        finish.setXY(i, mat.roughness, metal)
      }
      for (let j = 0; j < g.index.count; j++) index[cursor++] = first + g.index.getX(j)
      first += xyz.count
      group.remove(node)
    }
    geometry.setAttribute('position', position)
    geometry.setAttribute('normal', normal)
    geometry.setAttribute('swatch', swatch)
    geometry.setAttribute('finish', finish)
    geometry.setIndex(new T.BufferAttribute(index, 1))
    const material = new T.MeshStandardMaterial({ name: 'Paint', side: parts[0].material.side })
    const skin = new T.Mesh(geometry, material)
    skin.name = group.name + '_Skin'
    group.add(skin)
  }
}
