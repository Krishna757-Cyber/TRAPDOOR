import { useEffect, useRef } from 'react';
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { CardId } from '../../shared';
import type { BeaconPoint } from '../../shared/api';
import type { LatticeNodeState } from '../components/LatticeMini2D';
import { CameraRig, type AxisSnap } from './CameraRig';
import { FrameTimeGuard, computeTargetDpr, getLatticeQueryOverride } from './guard';
import {
  ALL_NODE_POSITIONS,
  areLatticeNeighbors,
  buildGridEdgePositions,
} from './layout';

export type LatticeCanvasProps = {
  mode: 'reveal' | 'atlas';
  states: ReadonlyMap<CardId, LatticeNodeState>;
  heatCounts?: readonly number[] | undefined;
  firstCounterCounts?: readonly number[] | undefined;
  beacons?: readonly BeaconPoint[] | undefined;
  comparePathIds?: readonly CardId[] | undefined;
  snapRequest?: { axis: AxisSnap; seq: number } | null | undefined;
  onSelectNode?: ((id: CardId) => void) | undefined;
  onFallback: (reason: string) => void;
};

function makeHaloTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 233, 176, 0.95)');
    grad.addColorStop(0.45, 'rgba(255, 200, 87, 0.35)');
    grad.addColorStop(1, 'rgba(255, 200, 87, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makeBeaconFallbackTexture(initial: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.beginPath();
    ctx.arc(48, 48, 42, 0, Math.PI * 2);
    ctx.fillStyle = '#D9B565';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFE9B0';
    ctx.stroke();

    ctx.fillStyle = '#070B16';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initial, 48, 50);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

const LatticeCanvas = ({
  mode,
  states,
  heatCounts,
  firstCounterCounts,
  beacons,
  comparePathIds,
  snapRequest,
  onSelectNode,
  onFallback,
}: LatticeCanvasProps) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<CameraRig | null>(null);
  const stateVersionRef = useRef(0);
  const stateRef = useRef({
    states,
    heatCounts,
    firstCounterCounts,
    beacons,
    comparePathIds,
    mode,
    onSelectNode,
  });

  useEffect(() => {
    stateVersionRef.current += 1;
    stateRef.current = {
      states,
      heatCounts,
      firstCounterCounts,
      beacons,
      comparePathIds,
      mode,
      onSelectNode,
    };
  }, [states, heatCounts, firstCounterCounts, beacons, comparePathIds, mode, onSelectNode]);

  useEffect(() => {
    if (snapRequest && rigRef.current) {
      rigRef.current.snapTo(snapRequest.axis, performance.now());
    }
  }, [snapRequest]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      onFallback('webgl-init');
      return;
    }

    const dpr = computeTargetDpr();
    renderer.setPixelRatio(dpr);
    renderer.setSize(
      Math.max(240, container.clientWidth),
      Math.max(220, container.clientHeight)
    );
    renderer.setClearColor('#070B16', 1);
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.shadowMap.enabled = false;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      onFallback('webgl-context-lost');
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const scene = new Scene();
    scene.background = new Color('#070B16');
    scene.fog = new FogExp2('#070B16', 0.07);

    const camera = new PerspectiveCamera(
      38,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      60
    );
    const rig = new CameraRig();
    rigRef.current = rig;
    rig.update(camera, performance.now(), 0);

    const ambient = new AmbientLight('#1B2646', 0.6);
    const keyLight = new DirectionalLight('#FFC98A', 1.1);
    keyLight.position.set(-5, 8, 6);
    const rimLight = new DirectionalLight('#5F7BC4', 0.5);
    rimLight.position.set(6, -4, -5);
    scene.add(ambient, keyLight, rimLight);

    // Lattice wireframe edges + luminous accepted filaments
    const edgeGeo = new BufferGeometry();
    edgeGeo.setAttribute(
      'position',
      new BufferAttribute(buildGridEdgePositions(), 3)
    );
    const edgeMat = new LineBasicMaterial({
      color: '#2A3858',
      transparent: true,
      opacity: 0.22,
    });
    const gridSegments = new LineSegments(edgeGeo, edgeMat);
    scene.add(gridSegments);

    const neighborPairs: [number, number][] = [];
    for (let i = 0; i < 48; i++) {
      for (let j = i + 1; j < 48; j++) {
        if (areLatticeNeighbors(i, j)) neighborPairs.push([i, j]);
      }
    }
    const litEdgeGeo = new BufferGeometry();
    const litEdgePositions = new Float32Array(neighborPairs.length * 6);
    litEdgeGeo.setAttribute('position', new BufferAttribute(litEdgePositions, 3));
    litEdgeGeo.setDrawRange(0, 0);
    const litEdgeMat = new LineBasicMaterial({
      color: '#FFC857',
      transparent: true,
      opacity: 0.72,
    });
    const litSegments = new LineSegments(litEdgeGeo, litEdgeMat);
    scene.add(litSegments);

    // Counter-rotating brass astrolabe gimbal rings
    const outerRingGeo = new TorusGeometry(4.45, 0.026, 8, 72);
    const innerRingGeo = new TorusGeometry(3.85, 0.02, 8, 64);
    const outerRingMat = new MeshBasicMaterial({
      color: '#C39A45',
      transparent: true,
      opacity: 0.28,
    });
    const innerRingMat = new MeshBasicMaterial({
      color: '#8A6A2B',
      transparent: true,
      opacity: 0.32,
    });
    const outerGimbal = new Mesh(outerRingGeo, outerRingMat);
    outerGimbal.rotation.set(0.55, 0.2, 0);
    const innerGimbal = new Mesh(innerRingGeo, innerRingMat);
    innerGimbal.rotation.set(-0.7, 0.4, 0.3);
    scene.add(outerGimbal, innerGimbal);

    // Dust particles (140 points <= 200 budget)
    const dustCount = 140;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = ((i * 73) % 100) / 10 - 5;
      dustPos[i * 3 + 1] = ((i * 41) % 100) / 10 - 5;
      dustPos[i * 3 + 2] = ((i * 29) % 100) / 10 - 5;
    }
    const dustGeo = new BufferGeometry();
    dustGeo.setAttribute('position', new BufferAttribute(dustPos, 3));
    const dustMat = new PointsMaterial({
      color: '#E7DCC2',
      size: 0.035,
      transparent: true,
      opacity: 0.1,
    });
    const dustPoints = new Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Three InstancedMeshes for nodes
    const sphereGeo = new SphereGeometry(0.34, 16, 12);
    const unknownMat = new MeshStandardMaterial({
      color: '#2A3858',
      emissive: '#1C2744',
      emissiveIntensity: 0.2,
      roughness: 0.7,
    });
    const rejectedMat = new MeshStandardMaterial({
      color: '#5E3D4B',
      emissive: '#1E0F17',
      emissiveIntensity: 0.14,
      roughness: 0.78,
    });
    const acceptedMat = new MeshStandardMaterial({
      color: '#FFD166',
      emissive: '#FFC857',
      emissiveIntensity: 2.1,
      roughness: 0.3,
    });

    const unknownMesh = new InstancedMesh(sphereGeo, unknownMat, 48);
    const rejectedMesh = new InstancedMesh(sphereGeo, rejectedMat, 48);
    const acceptedMesh = new InstancedMesh(sphereGeo, acceptedMat, 48);
    unknownMesh.frustumCulled = false;
    rejectedMesh.frustumCulled = false;
    acceptedMesh.frustumCulled = false;
    scene.add(unknownMesh, rejectedMesh, acceptedMesh);

    // Additive halos for lit nodes
    const haloTex = makeHaloTexture();
    const haloSprites: Sprite[] = [];
    for (let i = 0; i < 48; i++) {
      const mat = new SpriteMaterial({
        map: haloTex,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      });
      const sp = new Sprite(mat);
      sp.visible = false;
      const pos = ALL_NODE_POSITIONS[i]!;
      sp.position.set(pos[0], pos[1], pos[2]);
      sp.scale.set(1.25, 1.25, 1.25);
      scene.add(sp);
      haloSprites.push(sp);
    }

    // Ring markers for top first-counterexample nodes in Atlas
    const ringGeo = new RingGeometry(0.46, 0.56, 24);
    const ringMat = new MeshBasicMaterial({
      color: '#E9CE8F',
      side: DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const ringMeshes: Mesh[] = [0, 1, 2].map(() => {
      const m = new Mesh(ringGeo, ringMat);
      m.visible = false;
      scene.add(m);
      return m;
    });

    // Beacon billboards (up to 12)
    const beaconSprites: Sprite[] = [];
    for (let i = 0; i < 12; i++) {
      const sp = new Sprite(
        new SpriteMaterial({
          transparent: true,
          depthTest: false,
        })
      );
      sp.visible = false;
      scene.add(sp);
      beaconSprites.push(sp);
    }

    // Compare polyline
    const pathGeo = new BufferGeometry();
    const pathMat = new LineBasicMaterial({
      color: '#FFC857',
      transparent: true,
      opacity: 0.9,
    });
    const pathLine = new Line(pathGeo, pathMat);
    pathLine.visible = false;
    scene.add(pathLine);

    let disposed = false;
    const dummy = new Object3D();
    const zeroMatrix = new Matrix4().makeScale(0, 0, 0);
    const smoothScale = new Float32Array(48).fill(0.35);
    let syncedStateVersion = -1;
    let scalesSettled = false;

    const syncInstances = () => {
      const targetVersion = stateVersionRef.current;
      const stateChanged = targetVersion !== syncedStateVersion;
      if (!stateChanged && scalesSettled) {
        return;
      }

      const { states: curStates, heatCounts: heat, firstCounterCounts: fc, beacons: bcs, comparePathIds: pathIds, mode: curMode } =
        stateRef.current;

      const maxHeat = heat ? Math.max(1, ...heat) : 1;
      const litFlags = new Uint8Array(48);
      let maxDelta = 0;

      for (let id = 0; id < 48; id++) {
        const pos = ALL_NODE_POSITIONS[id]!;
        const st = curStates.get(id) ?? 'unknown';
        const isLit = st === 'accepted' || st === 'revealed-accepted';
        const isRejected = st === 'rejected' || st === 'revealed-rejected';
        litFlags[id] = isLit ? 1 : 0;

        const targetScale =
          curMode === 'atlas' && heat
            ? 0.6 + 0.8 * ((heat[id] ?? 0) / maxHeat)
            : isLit
              ? 0.84
              : isRejected
                ? 0.56
                : 0.34;
        const delta = targetScale - smoothScale[id]!;
        maxDelta = Math.max(maxDelta, Math.abs(delta));
        smoothScale[id] = Math.abs(delta) < 0.002 ? targetScale : smoothScale[id]! + delta * 0.22;
        const sc = smoothScale[id]!;

        dummy.position.set(pos[0], pos[1], pos[2]);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();

        unknownMesh.setMatrixAt(id, !isLit && !isRejected ? dummy.matrix : zeroMatrix);
        rejectedMesh.setMatrixAt(id, isRejected ? dummy.matrix : zeroMatrix);
        acceptedMesh.setMatrixAt(id, isLit ? dummy.matrix : zeroMatrix);

        const halo = haloSprites[id]!;
        halo.visible = isLit;
        const hs = sc * 2.15;
        halo.scale.set(hs, hs, hs);
      }

      unknownMesh.instanceMatrix.needsUpdate = true;
      rejectedMesh.instanceMatrix.needsUpdate = true;
      acceptedMesh.instanceMatrix.needsUpdate = true;
      scalesSettled = maxDelta < 0.002;

      if (!stateChanged) {
        return;
      }
      syncedStateVersion = targetVersion;

      let litVertCount = 0;
      const posAttr = litEdgeGeo.getAttribute('position') as BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let idx = 0; idx < neighborPairs.length; idx++) {
        const [a, b] = neighborPairs[idx]!;
        if (litFlags[a] === 1 && litFlags[b] === 1) {
          const pa = ALL_NODE_POSITIONS[a]!;
          const pb = ALL_NODE_POSITIONS[b]!;
          arr[litVertCount * 3] = pa[0];
          arr[litVertCount * 3 + 1] = pa[1];
          arr[litVertCount * 3 + 2] = pa[2];
          arr[litVertCount * 3 + 3] = pb[0];
          arr[litVertCount * 3 + 4] = pb[1];
          arr[litVertCount * 3 + 5] = pb[2];
          litVertCount += 2;
        }
      }
      posAttr.needsUpdate = true;
      litEdgeGeo.setDrawRange(0, litVertCount);

      // Top 3 first-counterexample rings
      for (const r of ringMeshes) r.visible = false;
      if (curMode === 'atlas' && fc) {
        const top3 = fc
          .map((count, cardId) => ({ count, cardId }))
          .filter((x) => x.count > 0)
          .sort((a, b) => b.count - a.count)
          .slice(0, 3);
        top3.forEach((item, idx) => {
          const ring = ringMeshes[idx];
          const p = ALL_NODE_POSITIONS[item.cardId];
          if (ring && p) {
            ring.position.set(p[0], p[1], p[2]);
            ring.visible = true;
          }
        });
      }

      // Beacons
      for (const sp of beaconSprites) sp.visible = false;
      if (curMode === 'atlas' && bcs) {
        bcs.slice(0, 12).forEach((b, idx) => {
          const sp = beaconSprites[idx];
          const p = ALL_NODE_POSITIONS[b.cardId];
          if (!sp || !p) return;
          const mat = sp.material as SpriteMaterial;
          const key = `${b.username}:${b.avatarUrl ?? ''}`;
          if (sp.userData.key !== key) {
            sp.userData.key = key;
            const fallbackTex = makeBeaconFallbackTexture(
              b.username[0]?.toUpperCase() ?? 'I'
            );
            mat.map?.dispose();
            mat.map = fallbackTex;
            mat.needsUpdate = true;

            if (b.avatarUrl) {
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => {
                if (disposed) return;
                const c = document.createElement('canvas');
                c.width = 96;
                c.height = 96;
                const cctx = c.getContext('2d');
                if (!cctx) return;
                cctx.beginPath();
                cctx.arc(48, 48, 44, 0, Math.PI * 2);
                cctx.clip();
                cctx.drawImage(img, 4, 4, 88, 88);
                const tex = new CanvasTexture(c);
                tex.colorSpace = SRGBColorSpace;
                mat.map?.dispose();
                mat.map = tex;
                mat.needsUpdate = true;
              };
              img.src = b.avatarUrl;
            }
          }
          sp.position.set(p[0], p[1] + 0.65, p[2]);
          sp.scale.set(0.65, 0.65, 0.65);
          sp.visible = true;
        });
      }

      // Compare path polyline
      if (curMode === 'atlas' && pathIds && pathIds.length > 1) {
        const pts = pathIds.map((id) => {
          const p = ALL_NODE_POSITIONS[id]!;
          return new Vector3(p[0], p[1], p[2]);
        });
        pathGeo.setFromPoints(pts);
        pathLine.visible = true;
      } else {
        pathLine.visible = false;
      }
    };

    // Pointer / drag / pinch / tap raycast
    const raycaster = new Raycaster();
    const pointerNdc = new Vector2();
    const pointers = new Map<number, { x: number; y: number }>();
    let dragStart = { x: 0, y: 0 };
    let dragged = false;
    let prevPinchDist = 0;
    let lastTapAt = 0;

    const onPointerDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        dragStart = { x: e.clientX, y: e.clientY };
        dragged = false;
      } else if (pointers.size === 2) {
        const pts = [...pointers.values()];
        prevPinchDist = Math.hypot(
          pts[0]!.x - pts[1]!.x,
          pts[0]!.y - pts[1]!.y
        );
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 6) {
          dragged = true;
        }
        rig.rotateBy(-dx * 0.008, -dy * 0.008, performance.now());
      } else if (pointers.size === 2) {
        const pts = [...pointers.values()];
        const dist = Math.hypot(
          pts[0]!.x - pts[1]!.x,
          pts[0]!.y - pts[1]!.y
        );
        if (prevPinchDist > 0) {
          rig.zoomBy((prevPinchDist - dist) * 0.03, performance.now());
        }
        prevPinchDist = dist;
        dragged = true;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) prevPinchDist = 0;

      if (!dragged && pointers.size === 0) {
        const now = performance.now();
        if (now - lastTapAt < 280) {
          rig.snapTo('threeQuarter', now);
          lastTapAt = 0;
          return;
        }
        lastTapAt = now;

        const cb = stateRef.current.onSelectNode;
        if (cb) {
          const rect = canvas.getBoundingClientRect();
          pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNdc, camera);
          let bestId: CardId | null = null;
          let bestDist = 0.65;
          for (let id = 0; id < 48; id++) {
            const p = ALL_NODE_POSITIONS[id]!;
            const dist = raycaster.ray.distanceToPoint(new Vector3(p[0], p[1], p[2]));
            if (dist < bestDist) {
              bestDist = dist;
              bestId = id;
            }
          }
          if (bestId !== null) cb(bestId);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      rig.zoomBy(e.deltaY * 0.01, performance.now());
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(220, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let visible = !document.hidden;
    const onVisibility = () => {
      visible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    let inViewport = true;
    const io = new IntersectionObserver(
      (entries) => {
        inViewport = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const guard = new FrameTimeGuard(65, 2500, 900, 12);
    const force3d = getLatticeQueryOverride() === '3d';
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (!visible || !inViewport) {
        lastTs = now;
        return;
      }

      const dtMs = Math.min(200, Math.max(1, now - lastTs));
      lastTs = now;

      if (!force3d && guard.record(dtMs, now)) {
        onFallback('slow-frames');
        return;
      }

      syncInstances();
      rig.update(camera, now, dtMs / 1000);
      for (const ring of ringMeshes) {
        if (ring.visible) ring.lookAt(camera.position);
      }
      outerGimbal.rotation.y += 0.14 * (dtMs / 1000);
      outerGimbal.rotation.z += 0.04 * (dtMs / 1000);
      innerGimbal.rotation.y -= 0.18 * (dtMs / 1000);
      innerGimbal.rotation.x += 0.05 * (dtMs / 1000);
      dustPoints.rotation.y += 0.008 * (dtMs / 1000);
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(frame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);

      sphereGeo.dispose();
      unknownMat.dispose();
      rejectedMat.dispose();
      acceptedMat.dispose();
      edgeGeo.dispose();
      edgeMat.dispose();
      litEdgeGeo.dispose();
      litEdgeMat.dispose();
      outerRingGeo.dispose();
      innerRingGeo.dispose();
      outerRingMat.dispose();
      innerRingMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      pathGeo.dispose();
      pathMat.dispose();
      haloTex.dispose();
      for (const sp of haloSprites) sp.material.dispose();
      for (const sp of beaconSprites) {
        const m = sp.material as SpriteMaterial;
        m.map?.dispose();
        m.dispose();
      }
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [onFallback]);

  return (
    <div
      ref={mountRef}
      style={{
        width: '100%',
        height: '100%',
        minHeight: '240px',
        borderRadius: 'var(--r-l)',
        overflow: 'hidden',
        border: '1px solid rgba(233, 206, 143, 0.2)',
        background: '#070B16',
      }}
    />
  );
};

export default LatticeCanvas;
