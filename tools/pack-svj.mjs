import {NodeIO} from '@gltf-transform/core'
import {EXTMeshoptCompression} from '@gltf-transform/extensions'
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer'
import assert from 'node:assert/strict'

// Keep mesh order and the exact position/normal streams indexed by svj-occlusion.bin.
// Only the carbon weave samples UVs. No welding, simplification or vertex reorder.
export async function packSVJ(path){
  await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
  const io=new NodeIO().registerExtensions([EXTMeshoptCompression])
    .registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder})
  const doc=await io.read(path)
  const nodes=doc.getRoot().listNodes()
  for(const node of nodes){
    for(const prim of node.getMesh()?.listPrimitives()||[]){
      for(const semantic of prim.listSemantics()){
        if(!semantic.startsWith('TEXCOORD')||semantic==='TEXCOORD_0'&&node.getName().includes('_CARBONE'))continue
        const attribute=prim.getAttribute(semantic)
        prim.setAttribute(semantic,null)
        if(attribute.listParents().length===1)attribute.dispose()
      }
    }
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
  const binary=await io.writeBinary(doc)
  const decoded=(await io.readBinary(binary)).getRoot().listNodes()
  assert.equal(decoded.length,nodes.length)
  for(const [i,node] of nodes.entries()){
    assert.equal(decoded[i].getName(),node.getName())
    for(const [j,p] of (node.getMesh()?.listPrimitives()||[]).entries()){
      const q=decoded[i].getMesh().listPrimitives()[j]
      for(const attr of p.listSemantics())assert.deepEqual(q.getAttribute(attr).getArray(),p.getAttribute(attr).getArray())
      assert.equal(q.getIndices().getCount(),p.getIndices().getCount())
    }
  }
  return Buffer.from(binary)
}
