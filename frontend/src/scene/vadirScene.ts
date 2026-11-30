import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type AccountVisualMode = 'personal' | 'business';

export interface VadirSceneController {
  setMode: (mode: AccountVisualMode) => void;
  setPointer: (nx: number, ny: number) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

// Pre-allocated scratch helpers to keep the render loop GC-free
const _dummyMatrix = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _dummyEuler = new THREE.Euler();
const _tmpColor = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createProceduralSurfaceTextures(maxAnisotropy: number) {
  // Subtle micro-brushed anodized cobalt roughness map (linear space)
  const size = 256;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');
  if (rctx) {
    rctx.fillStyle = '#555555';
    rctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const lum = 72 + Math.floor(Math.sin(y * 0.25) * 18 + (y % 5) * 6);
      rctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      rctx.fillRect(0, y, size, 1);
    }
  }
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = maxAnisotropy;

  // Soft architectural cobalt albedo gradient map (sRGB space)
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 256;
  colorCanvas.height = 256;
  const cctx = colorCanvas.getContext('2d');
  if (cctx) {
    const grad = cctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#1D4ED8');
    grad.addColorStop(0.5, '#3B82F6');
    grad.addColorStop(1, '#93C5FD');
    cctx.fillStyle = grad;
    cctx.fillRect(0, 0, 256, 256);
  }
  const albedoMap = new THREE.CanvasTexture(colorCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = maxAnisotropy;

  return { roughnessMap, albedoMap };
}

function buildCompositeEmblem(
  isSoftwareGl: boolean,
  albedoMap: THREE.CanvasTexture,
  roughnessMap: THREE.CanvasTexture
) {
  // Composite 9-part architectural light sculpture (no single raw primitive)
  const sculptureGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials with distinct roughness/metalness contrast (>= 0.25 delta between adjacent parts)
  const anodizedCobaltMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1d4ed8'),
      map: albedoMap,
      roughnessMap,
      metalness: 0.72,
      roughness: 0.28,
      clearcoat: 0.6,
      clearcoatRoughness: 0.22,
    })
  );

  const mattePorcelainBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#60a5fa'),
      metalness: 0.14,
      roughness: 0.62,
    })
  );

  const brushedSilverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#dbeafe'),
      metalness: 0.9,
      roughness: 0.18,
      clearcoat: 0.35,
    })
  );

  const luminousCrystalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#bfdbfe'),
      emissive: new THREE.Color('#2563eb'),
      emissiveIntensity: 0.35,
      metalness: 0.08,
      roughness: 0.12,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 0.94,
      ior: 1.48,
      thickness: 0.8,
      depthWrite: !isSoftwareGl,
    })
  );

  // Part 1: Primary silhouette — Beveled hexagonal architectural frame (ExtrudeGeometry)
  const hexOuter = new THREE.Shape();
  const outerR = 1.62;
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * outerR;
    const y = Math.sin(angle) * outerR;
    if (i === 0) hexOuter.moveTo(x, y);
    else hexOuter.lineTo(x, y);
  }
  hexOuter.closePath();

  const hexHole = new THREE.Path();
  const innerR = 1.24;
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * innerR;
    const y = Math.sin(angle) * innerR;
    if (i === 0) hexHole.moveTo(x, y);
    else hexHole.lineTo(x, y);
  }
  hexHole.closePath();
  hexOuter.holes.push(hexHole);

  const primaryFrameGeo = trackGeo(
    new THREE.ExtrudeGeometry(hexOuter, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 12,
    })
  );
  primaryFrameGeo.center();
  const primaryFrame = new THREE.Mesh(primaryFrameGeo, anodizedCobaltMat);
  primaryFrame.castShadow = !isSoftwareGl;
  primaryFrame.receiveShadow = !isSoftwareGl;
  sculptureGroup.add(primaryFrame);

  // Part 2: Secondary silhouette — Sculpted LatheGeometry spindle core (VADIRAS central prism)
  const spindlePoints = [
    new THREE.Vector2(0.0, -0.78),
    new THREE.Vector2(0.24, -0.45),
    new THREE.Vector2(0.56, 0.0),
    new THREE.Vector2(0.24, 0.45),
    new THREE.Vector2(0.0, 0.78),
  ];
  const coreGeo = trackGeo(new THREE.LatheGeometry(spindlePoints, 8));
  const coreMesh = new THREE.Mesh(coreGeo, luminousCrystalMat);
  coreMesh.renderOrder = 2;
  sculptureGroup.add(coreMesh);

  // Part 3: Secondary read — Inner beveled diamond collar around core
  const collarShape = new THREE.Shape();
  collarShape.moveTo(0, 0.92);
  collarShape.lineTo(0.92, 0);
  collarShape.lineTo(0, -0.92);
  collarShape.lineTo(-0.92, 0);
  collarShape.closePath();
  const collarHole = new THREE.Path();
  collarHole.moveTo(0, 0.74);
  collarHole.lineTo(0.74, 0);
  collarHole.lineTo(0, -0.74);
  collarHole.lineTo(-0.74, 0);
  collarHole.closePath();
  collarShape.holes.push(collarHole);

  const collarGeo = trackGeo(
    new THREE.ExtrudeGeometry(collarShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    })
  );
  collarGeo.center();
  const collarMesh = new THREE.Mesh(collarGeo, brushedSilverMat);
  collarMesh.rotation.x = Math.PI * 0.14;
  sculptureGroup.add(collarMesh);

  // Part 4 & 5: Sweeping orbital light ribbons (TubeGeometry along 3D CatmullRomCurve3)
  const buildOrbitRibbon = (radius: number, tiltX: number, tiltY: number, tubeRadius: number) => {
    const pts: THREE.Vector3[] = [];
    const steps = 32;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wave = Math.sin(a * 2) * 0.22;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, wave, Math.sin(a) * radius));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 72, tubeRadius, 12, true));
    const mesh = new THREE.Mesh(tubeGeo, mattePorcelainBlueMat);
    mesh.rotation.set(tiltX, tiltY, 0);
    return mesh;
  };

  const outerOrbit = buildOrbitRibbon(2.15, 0.62, 0.25, 0.032);
  const innerOrbit = buildOrbitRibbon(1.78, -0.52, -0.35, 0.024);
  sculptureGroup.add(outerOrbit);
  sculptureGroup.add(innerOrbit);

  // Parts 6, 7, 8: Precision machined metallic accent fins at 120° intervals
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.07, 0);
  finShape.lineTo(0.07, 0);
  finShape.lineTo(0.03, 0.42);
  finShape.lineTo(-0.03, 0.42);
  finShape.closePath();

  const finGeo = trackGeo(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    })
  );
  finGeo.center();

  const accentGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const fin = new THREE.Mesh(finGeo, brushedSilverMat);
    fin.position.set(Math.cos(angle) * 1.44, Math.sin(angle) * 1.44, 0.14);
    fin.rotation.z = angle - Math.PI / 2;
    accentGroup.add(fin);
  }
  sculptureGroup.add(accentGroup);

  // Part 9: Subtle radial contact glow halo plane behind sculpture
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 256;
  haloCanvas.height = 256;
  const hctx = haloCanvas.getContext('2d');
  if (hctx) {
    const rad = hctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    rad.addColorStop(0, 'rgba(147, 197, 253, 0.36)');
    rad.addColorStop(0.45, 'rgba(59, 130, 246, 0.16)');
    rad.addColorStop(1, 'rgba(16, 55, 164, 0)');
    hctx.fillStyle = rad;
    hctx.fillRect(0, 0, 256, 256);
  }
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(haloTex);

  const haloGeo = trackGeo(new THREE.PlaneGeometry(5.6, 5.6));
  const haloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const haloPlane = new THREE.Mesh(haloGeo, haloMat);
  haloPlane.position.z = -1.2;
  sculptureGroup.add(haloPlane);

  return {
    sculptureGroup,
    primaryFrame,
    coreMesh,
    collarMesh,
    outerOrbit,
    innerOrbit,
    accentGroup,
    disposables,
  };
}

export function createVadirScene(
  container: HTMLElement,
  options: { reducedMotion: boolean }
): VadirSceneController {
  const isSoftwareGl = detectSoftwareGl();

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  const scene = new THREE.Scene();
  // Horizon-matched exponential fog for atmospheric cobalt depth
  scene.fog = new THREE.FogExp2(0x10359b, 0.085);

  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 45);
  camera.position.set(0, 0.15, 7.6);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';

  container.appendChild(renderer.domElement);

  // Studio PBR environment reflections via RoomEnvironment + PMREMGenerator
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  pmremGenerator.dispose();

  // Balanced 3-point warm/cool studio lighting rig
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0b1f5e, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.9);
  keyLight.position.set(4.5, 5.2, 5.8);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.45);
  rimLight.position.set(-4.5, -2.2, -3.5);
  scene.add(rimLight);

  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const { roughnessMap, albedoMap } = createProceduralSurfaceTextures(maxAnisotropy);

  const {
    sculptureGroup,
    primaryFrame,
    coreMesh,
    collarMesh,
    outerOrbit,
    innerOrbit,
    disposables,
  } = buildCompositeEmblem(isSoftwareGl, albedoMap, roughnessMap);

  // Position sculpture subtly in the upper-right visual pocket of the left panel
  sculptureGroup.position.set(0.35, 0.35, 0);
  sculptureGroup.scale.setScalar(0.86);
  scene.add(sculptureGroup);

  // InstancedMesh of 42 soft luminous architectural nodes floating in deep space
  const nodeCount = 42;
  const nodeGeo = new THREE.OctahedronGeometry(0.055, 0);
  const nodeMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x60a5fa,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.4,
  });
  const nodesMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
  nodesMesh.frustumCulled = false;

  interface NodeSeed {
    x: number;
    y: number;
    z: number;
    phase: number;
    speed: number;
    scale: number;
  }
  const nodeSeeds: NodeSeed[] = [];
  for (let i = 0; i < nodeCount; i++) {
    const angle = (i / nodeCount) * Math.PI * 2 + (i % 5) * 0.4;
    const radius = 2.0 + (i % 7) * 0.45;
    const seed: NodeSeed = {
      x: Math.cos(angle) * radius,
      y: ((i % 9) - 4) * 0.65,
      z: -1.8 - (i % 6) * 0.55,
      phase: i * 0.73,
      speed: 0.22 + (i % 4) * 0.06,
      scale: 0.65 + (i % 5) * 0.16,
    };
    nodeSeeds.push(seed);

    _dummyPos.set(seed.x, seed.y, seed.z);
    _dummyEuler.set(seed.phase, seed.phase * 0.5, 0);
    _dummyQuat.setFromEuler(_dummyEuler);
    _dummyScale.setScalar(seed.scale);
    _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
    nodesMesh.setMatrixAt(i, _dummyMatrix);

    _tmpColor.setHex(i % 3 === 0 ? 0xe0f2fe : i % 3 === 1 ? 0x93c5fd : 0x60a5fa);
    nodesMesh.setColorAt(i, _tmpColor);
  }
  nodesMesh.instanceMatrix.needsUpdate = true;
  if (nodesMesh.instanceColor) nodesMesh.instanceColor.needsUpdate = true;
  nodesMesh.computeBoundingSphere();
  scene.add(nodesMesh);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Interactive kinetic state (smoothly damped)
  let targetModeRotY = 0.25;
  let targetModeRotX = 0.14;
  let targetSpread = 0.0;
  let targetCamZ = 7.6;
  let pointerX = 0;
  let pointerY = 0;

  let currentRotY = targetModeRotY;
  let currentRotX = targetModeRotX;
  let currentSpread = targetSpread;
  let currentCamZ = targetCamZ;
  let currentPointerX = 0;
  let currentPointerY = 0;

  let disposed = false;
  let contextLost = false;
  let frameId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  const handleContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
  };

  const handleContextRestored = () => {
    contextLost = false;
    lastTime = performance.now();
    scheduleNext();
  };

  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  function updateScene(dt: number) {
    elapsed += dt;

    currentRotY = THREE.MathUtils.damp(currentRotY, targetModeRotY, 3.2, dt);
    currentRotX = THREE.MathUtils.damp(currentRotX, targetModeRotX, 3.2, dt);
    currentSpread = THREE.MathUtils.damp(currentSpread, targetSpread, 3.8, dt);
    currentCamZ = THREE.MathUtils.damp(currentCamZ, targetCamZ, 3.2, dt);
    currentPointerX = THREE.MathUtils.damp(currentPointerX, pointerX, 3.0, dt);
    currentPointerY = THREE.MathUtils.damp(currentPointerY, pointerY, 3.0, dt);

    const breathe = options.reducedMotion ? 0 : Math.sin(elapsed * 0.55) * 0.08;
    const slowDrift = options.reducedMotion ? 0 : elapsed * 0.14;

    sculptureGroup.position.y = 0.35 + breathe;
    sculptureGroup.rotation.y = currentRotY + currentPointerX * 0.22 + slowDrift * 0.45;
    sculptureGroup.rotation.x = currentRotX - currentPointerY * 0.14;

    primaryFrame.rotation.z = slowDrift * 0.2;
    coreMesh.rotation.y = -slowDrift * 0.85;
    coreMesh.position.z = currentSpread * 0.26;
    collarMesh.rotation.z = slowDrift * 0.45 + currentSpread * 0.4;
    collarMesh.position.z = -currentSpread * 0.12;
    outerOrbit.rotation.z = slowDrift * 0.35;
    innerOrbit.rotation.y = -slowDrift * 0.42;

    camera.position.z = currentCamZ;
    camera.position.x = currentPointerX * 0.18;
    camera.position.y = 0.15 + currentPointerY * 0.14;
    camera.lookAt(0.15, 0.2, 0);

    if (!options.reducedMotion) {
      for (let i = 0; i < nodeCount; i++) {
        const s = nodeSeeds[i];
        const yOff = Math.sin(elapsed * s.speed + s.phase) * 0.18;
        const xOff = Math.cos(elapsed * s.speed * 0.7 + s.phase) * 0.1;
        _dummyPos.set(s.x + xOff, s.y + yOff, s.z);
        _dummyEuler.set(elapsed * 0.15 + s.phase, elapsed * 0.2 + s.phase, 0);
        _dummyQuat.setFromEuler(_dummyEuler);
        _dummyScale.setScalar(s.scale);
        _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
        nodesMesh.setMatrixAt(i, _dummyMatrix);
      }
      nodesMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || contextLost) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 120);
    }
  }

  function scheduleNext() {
    if (disposed || contextLost) return;
    if (options.reducedMotion) {
      renderer.render(scene, camera);
      return;
    }
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  function tick() {
    if (disposed || contextLost) return;
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.08);
    lastTime = now;

    updateScene(dt);
    renderer.render(scene, camera);
    scheduleNext();
  }

  // Initial draw
  updateScene(0.016);
  renderer.render(scene, camera);
  if (!options.reducedMotion) {
    scheduleNext();
  }

  return {
    setMode(mode: AccountVisualMode) {
      if (mode === 'business') {
        targetModeRotY = -0.35;
        targetModeRotX = 0.22;
        targetSpread = 1.0;
        targetCamZ = 7.35;
      } else {
        targetModeRotY = 0.25;
        targetModeRotX = 0.14;
        targetSpread = 0.0;
        targetCamZ = 7.6;
      }
      if (options.reducedMotion && !disposed && !contextLost) {
        updateScene(0.5);
        renderer.render(scene, camera);
      }
    },
    setPointer(nx: number, ny: number) {
      pointerX = THREE.MathUtils.clamp(nx, -1, 1);
      pointerY = THREE.MathUtils.clamp(ny, -1, 1);
    },
    resize(newWidth: number, newHeight: number) {
      if (disposed || newWidth <= 0 || newHeight <= 0) return;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight, false);
      if (options.reducedMotion && !contextLost) {
        renderer.render(scene, camera);
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      for (const item of disposables) {
        item.dispose();
      }
      roughnessMap.dispose();
      albedoMap.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
