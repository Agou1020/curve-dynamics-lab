import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GRAVITY } from './physics.js';

const TAU = Math.PI * 2;

function makeCurve(radius, y = 0, points = 256) {
  const vertices = [];
  for (let i = 0; i <= points; i += 1) {
    const a = (i / points) * TAU;
    vertices.push(new THREE.Vector3(radius * Math.cos(a), y, -radius * Math.sin(a)));
  }
  return new THREE.CatmullRomCurve3(vertices, false, 'centripetal');
}

function makeForceLabel(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 88;
  const context = canvas.getContext('2d');
  context.fillStyle = 'rgba(7, 18, 27, 0.92)';
  context.strokeStyle = color;
  context.lineWidth = 4;
  context.beginPath();
  context.roundRect(5, 5, 246, 78, 20);
  context.fill();
  context.stroke();
  context.fillStyle = color;
  context.font = '700 48px "Arial", "Noto Sans TC", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 128, 46);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
  sprite.scale.set(0.58, 0.2, 1);
  sprite.renderOrder = 5;
  return sprite;
}

function makeVectorArrow(color) {
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.12, roughness: 0.38 });
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 1, 10), material);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1, 12), material);
  group.add(shaft, head);
  group.userData.setVector = (direction, length) => {
    const up = new THREE.Vector3(0, 1, 0);
    group.quaternion.setFromUnitVectors(up, direction.clone().normalize());
    const headLength = Math.min(0.25, length * 0.42);
    const shaftLength = Math.max(length - headLength, 0.001);
    shaft.scale.y = shaftLength;
    shaft.position.y = shaftLength / 2;
    head.scale.y = headLength;
    head.position.y = shaftLength + headLength / 2;
  };
  return group;
}

function makeCar() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: '#e2eaed', metalness: 0.48, roughness: 0.24, clearcoat: 0.72, clearcoatRoughness: 0.22 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#102b3e', metalness: 0.34, roughness: 0.18, clearcoat: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#17232d', metalness: 0.24, roughness: 0.5 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: '#e9ffff', emissive: '#a3f2ff', emissiveIntensity: 1.15, roughness: 0.22 });
  const signalMat = new THREE.MeshStandardMaterial({ color: '#ffc46d', emissive: '#bd6423', emissiveIntensity: 0.6 });

  const box = (name, size, position, material, bevel = 0) => {
    const cornerRadius = Math.min(0.075, ...size.map((dimension) => dimension * 0.18));
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, cornerRadius), material);
    mesh.name = name;
    mesh.position.set(...position);
    if (bevel) mesh.geometry.translate(0, 0, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Side profile includes the wheel openings. Extrusion runs across the car.
  const bodyProfile = new THREE.Shape();
  bodyProfile.moveTo(-1.075, 0.29);
  bodyProfile.lineTo(-0.99, 0.29);
  bodyProfile.absarc(-0.72, 0.29, 0.27, Math.PI, 0, true);
  bodyProfile.lineTo(0.41, 0.29);
  bodyProfile.absarc(0.68, 0.29, 0.27, Math.PI, 0, true);
  bodyProfile.lineTo(1.075, 0.29);
  bodyProfile.lineTo(1.075, 0.53);
  bodyProfile.quadraticCurveTo(1.03, 0.65, 0.86, 0.66);
  bodyProfile.lineTo(-0.85, 0.66);
  bodyProfile.quadraticCurveTo(-1.075, 0.64, -1.075, 0.51);
  bodyProfile.closePath();
  const bodyGeometry = new THREE.ExtrudeGeometry(bodyProfile, {
    depth: 1.0, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018,
    bevelSegments: 3, curveSegments: 16, steps: 1,
  });
  bodyGeometry.rotateY(Math.PI / 2);
  bodyGeometry.translate(-0.5, 0, 0);
  const body = new THREE.Mesh(bodyGeometry, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  box('hood', [0.94, 0.22, 0.62], [0, 0.72, -0.66], bodyMat);
  box('trunk', [0.94, 0.2, 0.45], [0, 0.69, 0.79], bodyMat);
  const cabin = box('cabin', [0.8, 0.42, 0.98], [0, 0.86, 0.04], glassMat);
  const roof = box('roof', [0.72, 0.08, 0.6], [0, 1.09, 0.05], bodyMat);
  const frontGlass = box('front-glass', [0.72, 0.28, 0.08], [0, 0.9, -0.48], glassMat);
  frontGlass.rotation.x = -0.3;
  const rearGlass = box('rear-glass', [0.7, 0.25, 0.08], [0, 0.88, 0.53], glassMat);
  rearGlass.rotation.x = 0.3;
  box('side-glass-left', [0.035, 0.25, 0.58], [-0.407, 0.9, 0.02], glassMat);
  box('side-glass-right', [0.035, 0.25, 0.58], [0.407, 0.9, 0.02], glassMat);
  box('front-light-left', [0.24, 0.08, 0.045], [-0.32, 0.63, -1.105], headlightMat);
  box('front-light-right', [0.24, 0.08, 0.045], [0.32, 0.63, -1.105], headlightMat);
  box('front-signal-left', [0.09, 0.045, 0.035], [-0.43, 0.57, -1.105], signalMat);
  box('front-signal-right', [0.09, 0.045, 0.035], [0.43, 0.57, -1.105], signalMat);
  const grilleMat = new THREE.MeshStandardMaterial({ color: '#26343b', metalness: 0.3, roughness: 0.45 });
  const rearLampMat = new THREE.MeshStandardMaterial({ color: '#ff6875', emissive: '#7b101c', emissiveIntensity: 0.8 });
  box('front-grille', [0.36, 0.12, 0.055], [0, 0.52, -1.095], grilleMat);
  box('rear-light-left', [0.2, 0.075, 0.06], [-0.32, 0.63, 1.04], rearLampMat);
  box('rear-light-right', [0.2, 0.075, 0.06], [0.32, 0.63, 1.04], rearLampMat);
  box('rear-bumper', [0.94, 0.12, 0.12], [0, 0.4, 1.08], trimMat);
  box('front-bumper', [0.97, 0.1, 0.1], [0, 0.37, -1.075], trimMat);
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#b9c9cc', metalness: 0.72, roughness: 0.26 });
  for (const side of [-1, 1]) {
    box('door-sill', [0.035, 0.065, 0.83], [side * 0.515, 0.34, 0.02], trimMat);
    box('door-trim', [0.026, 0.025, 0.76], [side * 0.522, 0.57, 0.02], chromeMat);
    box('door-handle', [0.035, 0.035, 0.16], [side * 0.526, 0.65, 0.28], chromeMat);
    box('mirror-stem', [0.16, 0.035, 0.045], [side * 0.45, 0.78, -0.42], trimMat);
    box('mirror-housing', [0.13, 0.09, 0.16], [side * 0.54, 0.81, -0.42], bodyMat);
    box('window-pillar', [0.04, 0.28, 0.045], [side * 0.425, 0.91, 0.12], trimMat);
  }

  const dashboardMat = new THREE.MeshStandardMaterial({ color: '#17252d', metalness: 0.18, roughness: 0.58 });
  const displayMat = new THREE.MeshStandardMaterial({ color: '#183b3c', emissive: '#1a8270', emissiveIntensity: 0.45, roughness: 0.4 });
  const dashboard = box('cockpit-dashboard', [0.9, 0.16, 0.33], [0, 0.68, -0.42], dashboardMat);
  const dashScreen = box('cockpit-display', [0.3, 0.025, 0.012], [0, 0.775, -0.42], displayMat);
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 8, 28), trimMat);
  steeringWheel.name = 'cockpit-steering-wheel';
  steeringWheel.position.set(0, 0.83, -0.035);
  steeringWheel.castShadow = true;
  group.add(steeringWheel);
  const steeringHub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.055, 12), trimMat);
  steeringHub.name = 'cockpit-steering-hub';
  steeringHub.rotation.x = Math.PI / 2;
  steeringHub.position.set(0, 0.83, -0.035);
  group.add(steeringHub);
  group.userData.cockpitHide = [cabin, roof, frontGlass, rearGlass];
  group.userData.cockpitOnly = [dashboard, dashScreen, steeringWheel, steeringHub];

  const wheelSpinners = [];
  const frontWheelPivots = [];
  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 20);
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#11171d', roughness: 0.9 });
  const hubGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.17, 16);
  const hubMat = new THREE.MeshStandardMaterial({ color: '#a9bac2', metalness: 0.75, roughness: 0.22 });
  // Keep the full four-wheel track just outside the body shell so both sides
  // remain visible from elevated and low camera angles.
  for (const x of [-0.58, 0.58]) {
    for (const z of [-0.68, 0.72]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.29, z);
      group.add(pivot);
      const spinner = new THREE.Group();
      pivot.add(spinner);
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.castShadow = true;
      spinner.add(wheel);
      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = x * 0.08;
      spinner.add(hub);
      const rimFace = new THREE.Group();
      rimFace.position.x = Math.sign(x) * 0.09;
      const spokeGeometry = new RoundedBoxGeometry(0.018, 0.032, 0.19, 2, 0.012);
      for (let spoke = 0; spoke < 5; spoke += 1) {
        const arm = new THREE.Mesh(spokeGeometry, chromeMat);
        arm.rotation.x = (spoke / 5) * TAU;
        rimFace.add(arm);
      }
      spinner.add(rimFace);
      wheelSpinners.push(spinner);
      if (z < 0) frontWheelPivots.push(pivot);
    }
  }

  return { group, wheelSpinners, frontWheelPivots };
}

export default function CurveScene({ radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit }) {
  const hostRef = useRef(null);
  const liveRef = useRef({ radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit });
  useEffect(() => {
    liveRef.current = { radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit };
  }, [radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9bbcc2');
    scene.fog = new THREE.FogExp2('#b6cfcd', 0.018);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 260);
    camera.position.set(10, 10, 12);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    host.appendChild(renderer.domElement);

    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16;
    skyCanvas.height = 256;
    const skyContext = skyCanvas.getContext('2d');
    const skyGradient = skyContext.createLinearGradient(0, 0, 0, 256);
    skyGradient.addColorStop(0, '#315c78');
    skyGradient.addColorStop(0.46, '#78aeb8');
    skyGradient.addColorStop(0.78, '#b9d3ce');
    skyGradient.addColorStop(1, '#e2d8bb');
    skyContext.fillStyle = skyGradient;
    skyContext.fillRect(0, 0, 16, 256);
    const skyTexture = new THREE.CanvasTexture(skyCanvas);
    skyTexture.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(220, 32, 20),
      new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    scene.add(sky);

    scene.add(new THREE.HemisphereLight('#e5f5f3', '#314740', 1.7));
    const sun = new THREE.DirectionalLight('#fff1d4', 2.45);
    sun.position.set(-8, 15, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    sun.shadow.bias = -0.0003;
    scene.add(sun);

    const groundCanvas = document.createElement('canvas');
    groundCanvas.width = 256;
    groundCanvas.height = 256;
    const groundContext = groundCanvas.getContext('2d');
    groundContext.fillStyle = '#536d5a';
    groundContext.fillRect(0, 0, 256, 256);
    let textureSeed = 117;
    const seededRandom = () => {
      textureSeed = (textureSeed * 1664525 + 1013904223) >>> 0;
      return textureSeed / 4294967296;
    };
    const grassTones = ['#617b60', '#536f59', '#6b8061', '#5b7459'];
    for (let i = 0; i < 1050; i += 1) {
      groundContext.globalAlpha = 0.035 + seededRandom() * 0.075;
      groundContext.fillStyle = grassTones[Math.floor(seededRandom() * grassTones.length)];
      const bladeWidth = 2 + Math.floor(seededRandom() * 3);
      groundContext.fillRect(seededRandom() * 256, seededRandom() * 256, bladeWidth, 2 + seededRandom() * 3);
    }
    groundContext.globalAlpha = 1;
    const groundTexture = new THREE.CanvasTexture(groundCanvas);
    groundTexture.colorSpace = THREE.SRGBColorSpace;
    groundTexture.wrapS = THREE.RepeatWrapping;
    groundTexture.wrapT = THREE.RepeatWrapping;
    groundTexture.repeat.set(22, 22);
    groundTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    groundTexture.generateMipmaps = true;
    groundTexture.minFilter = THREE.LinearMipmapLinearFilter;
    groundTexture.magFilter = THREE.LinearFilter;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.MeshStandardMaterial({ map: groundTexture, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.18;
    ground.receiveShadow = true;
    scene.add(ground);

    const hillMaterials = ['#5f8189', '#74949a', '#56767f'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    const hillGeometry = new THREE.ConeGeometry(1, 1, 7, 2);
    for (let i = 0; i < 22; i += 1) {
      const a = (i / 22) * TAU + 0.07;
      const r = 37 + (i % 4) * 3.4;
      const height = 4.5 + ((i * 13) % 7) * 0.8;
      const hill = new THREE.Mesh(hillGeometry, hillMaterials[i % hillMaterials.length]);
      hill.position.set(r * Math.cos(a), height * 0.5 - 1.5, -r * Math.sin(a));
      hill.scale.set(6.5 + (i % 3) * 1.7, height, 6 + (i % 2) * 2);
      hill.rotation.y = a * 0.7;
      hill.castShadow = false;
      hill.receiveShadow = true;
      scene.add(hill);
    }

    const radius3d = 4.55;
    const roadWidth = 1.65;
    const roadOuterEdge = radius3d + roadWidth / 2;
    const runoffInnerRadius = roadOuterEdge + 0.08;
    const runoffOuterRadius = runoffInnerRadius + 3.8;
    const trackGroup = new THREE.Group();
    const forestGroup = new THREE.Group();
    scene.add(trackGroup, forestGroup);
    const infieldTexture = groundTexture.clone();
    infieldTexture.repeat.set(4, 4);
    infieldTexture.needsUpdate = true;
    const infield = new THREE.Mesh(
      new THREE.CircleGeometry(radius3d - roadWidth / 2 - 0.15, 160),
      new THREE.MeshStandardMaterial({ map: infieldTexture, color: '#c8d8b6', roughness: 1 }),
    );
    infield.rotation.x = -Math.PI / 2;
    infield.position.y = -0.15;
    infield.receiveShadow = true;
    trackGroup.add(infield);
    const roadBed = new THREE.Mesh(
      new THREE.RingGeometry(radius3d - roadWidth / 2 - 0.12, roadOuterEdge + 0.16, 192, 1),
      new THREE.MeshStandardMaterial({ color: '#90999a', roughness: 0.88 }),
    );
    roadBed.rotation.x = -Math.PI / 2;
    roadBed.position.y = -0.12;
    roadBed.receiveShadow = true;
    trackGroup.add(roadBed);

    const asphaltCanvas = document.createElement('canvas');
    asphaltCanvas.width = 256;
    asphaltCanvas.height = 256;
    const asphaltContext = asphaltCanvas.getContext('2d');
    asphaltContext.fillStyle = '#41494d';
    asphaltContext.fillRect(0, 0, 256, 256);
    const asphaltTones = ['#60686a', '#252f34', '#7a7e7b', '#343c41'];
    for (let i = 0; i < 5200; i += 1) {
      asphaltContext.globalAlpha = 0.08 + seededRandom() * 0.19;
      asphaltContext.fillStyle = asphaltTones[Math.floor(seededRandom() * asphaltTones.length)];
      const grain = 1 + seededRandom() * 2;
      asphaltContext.fillRect(seededRandom() * 256, seededRandom() * 256, grain, grain);
    }
    asphaltContext.globalAlpha = 1;
    const asphaltTexture = new THREE.CanvasTexture(asphaltCanvas);
    asphaltTexture.colorSpace = THREE.SRGBColorSpace;
    asphaltTexture.wrapS = THREE.RepeatWrapping;
    asphaltTexture.wrapT = THREE.RepeatWrapping;
    asphaltTexture.repeat.set(10, 4);
    asphaltTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const road = new THREE.Mesh(
      new THREE.RingGeometry(radius3d - roadWidth / 2, radius3d + roadWidth / 2, 160, 1),
      new THREE.MeshStandardMaterial({ map: asphaltTexture, color: '#c2c9c6', roughness: 0.82, metalness: 0.04 }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = -0.035;
    road.receiveShadow = true;
    road.castShadow = true;
    trackGroup.add(road);

    const gravelCanvas = document.createElement('canvas');
    gravelCanvas.width = 256;
    gravelCanvas.height = 256;
    const gravelContext = gravelCanvas.getContext('2d');
    gravelContext.fillStyle = '#99947d';
    gravelContext.fillRect(0, 0, 256, 256);
    const gravelTones = ['#c2b796', '#777f75', '#b4aa8b', '#858778'];
    for (let i = 0; i < 4200; i += 1) {
      gravelContext.globalAlpha = 0.14 + seededRandom() * 0.22;
      gravelContext.fillStyle = gravelTones[Math.floor(seededRandom() * gravelTones.length)];
      const grain = 1 + seededRandom() * 2;
      gravelContext.fillRect(seededRandom() * 256, seededRandom() * 256, grain, grain);
    }
    gravelContext.globalAlpha = 1;
    const gravelTexture = new THREE.CanvasTexture(gravelCanvas);
    gravelTexture.colorSpace = THREE.SRGBColorSpace;
    gravelTexture.wrapS = THREE.RepeatWrapping;
    gravelTexture.wrapT = THREE.RepeatWrapping;
    gravelTexture.repeat.set(32, 5);
    gravelTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const runoff = new THREE.Mesh(
      new THREE.RingGeometry(runoffInnerRadius, runoffOuterRadius, 192, 2),
      new THREE.MeshStandardMaterial({ map: gravelTexture, color: '#d0c9a7', roughness: 1 }),
    );
    runoff.rotation.x = -Math.PI / 2;
    runoff.position.y = -0.075;
    runoff.receiveShadow = true;
    trackGroup.add(runoff);

    const addRingLine = (r, color, thickness, y = 0.005, opacity = 1) => {
      const curve = makeCurve(r, y);
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 256, thickness, 5, false),
        new THREE.MeshStandardMaterial({ color, roughness: 0.72, transparent: opacity < 1, opacity }),
      );
      mesh.receiveShadow = true;
      trackGroup.add(mesh);
      return mesh;
    };
    // Keep the painted road edge clear of the raised curb blocks; coincident tubes
    // and curb faces cause depth-buffer flicker in this close camera view.
    addRingLine(runoffInnerRadius + 0.08, '#d5c49a', 0.025, -0.025, 0.82);
    addRingLine(runoffOuterRadius, '#c7b989', 0.035, -0.025, 0.92);

    const curbMaterials = [
      new THREE.MeshStandardMaterial({ color: '#e9ece7', roughness: 0.58 }),
      new THREE.MeshStandardMaterial({ color: '#d66659', roughness: 0.62 }),
    ];
    const curbSegments = 96;
    const curbRows = [radius3d - roadWidth / 2 + 0.12, radius3d + roadWidth / 2 - 0.12];
    const dummyCurb = new THREE.Object3D();
    for (const curbRadius of curbRows) {
      const segmentSpacing = (TAU * curbRadius) / curbSegments;
      const curbGeometry = new THREE.BoxGeometry(0.2, 0.055, Math.min(0.29, segmentSpacing * 0.9));
      curbMaterials.forEach((material, colorIndex) => {
        const count = curbSegments / 2;
        const curb = new THREE.InstancedMesh(curbGeometry, material, count);
        curb.castShadow = true;
        curb.receiveShadow = true;
        for (let i = colorIndex; i < curbSegments; i += 2) {
          const a = (i / curbSegments) * TAU;
          dummyCurb.position.set(curbRadius * Math.cos(a), 0.012, -curbRadius * Math.sin(a));
          dummyCurb.rotation.set(0, a, 0);
          dummyCurb.updateMatrix();
          curb.setMatrixAt(Math.floor(i / 2), dummyCurb.matrix);
        }
        curb.instanceMatrix.needsUpdate = true;
        trackGroup.add(curb);
      });
    }

    const dashMat = new THREE.MeshStandardMaterial({ color: '#f3f2e9', roughness: 0.78 });
    const dashGeo = new THREE.BoxGeometry(0.045, 0.018, 0.25);
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 64);
    const dashTransform = new THREE.Object3D();
    for (let i = 0; i < 64; i += 1) {
      const a = (i / 64) * TAU;
      dashTransform.position.set(radius3d * Math.cos(a), 0.012, -radius3d * Math.sin(a));
      dashTransform.rotation.y = a;
      dashTransform.updateMatrix();
      dashes.setMatrixAt(i, dashTransform.matrix);
    }
    dashes.receiveShadow = true;
    trackGroup.add(dashes);

    const railMat = new THREE.MeshStandardMaterial({ color: '#d3dcda', metalness: 0.62, roughness: 0.29 });
    const lowerRailMat = new THREE.MeshStandardMaterial({ color: '#71868a', metalness: 0.52, roughness: 0.42 });
    const reflectorMat = new THREE.MeshStandardMaterial({ color: '#ffc778', emissive: '#8b4e16', emissiveIntensity: 0.28, roughness: 0.3 });
    const outerBarrierRadius = runoffOuterRadius - 0.18;
    [outerBarrierRadius, radius3d - roadWidth / 2 - 0.12].forEach((r, index) => {
      const innerBarrier = index === 1;
      const topHeight = innerBarrier ? 0.37 : 0.52;
      const postHeight = innerBarrier ? 0.39 : 0.53;
      // Folded steel profile follows the bend and catches light along each ridge.
      const profile = [
        [-0.025, -0.12], [0.025, -0.09], [-0.018, -0.045],
        [0.025, 0], [-0.018, 0.045], [0.025, 0.09], [-0.025, 0.12],
      ];
      const railVertices = [];
      const railIndices = [];
      const railSegments = 256;
      for (let segment = 0; segment <= railSegments; segment += 1) {
        const a = (segment / railSegments) * TAU;
        for (const [offset, height] of profile) {
          railVertices.push((r + offset) * Math.cos(a), topHeight + height, -(r + offset) * Math.sin(a));
        }
        if (segment < railSegments) {
          for (let p = 0; p < profile.length - 1; p += 1) {
            const v = segment * profile.length + p;
            railIndices.push(v, v + 1, v + profile.length, v + 1, v + profile.length + 1, v + profile.length);
          }
        }
      }
      const railGeometry = new THREE.BufferGeometry();
      railGeometry.setAttribute('position', new THREE.Float32BufferAttribute(railVertices, 3));
      railGeometry.setIndex(railIndices);
      railGeometry.computeVertexNormals();
      const foldedRailMat = railMat.clone();
      foldedRailMat.side = THREE.DoubleSide;
      foldedRailMat.flatShading = true;
      const rail = new THREE.Mesh(railGeometry, foldedRailMat);
      const lowerRail = new THREE.Mesh(new THREE.TubeGeometry(makeCurve(r, innerBarrier ? 0.14 : 0.2), 320, 0.032, 6, false), lowerRailMat);
      rail.castShadow = true;
      rail.receiveShadow = true;
      lowerRail.castShadow = true;
      trackGroup.add(rail, lowerRail);
      const postGeo = new THREE.CylinderGeometry(0.045, 0.055, postHeight, 8);
      const posts = new THREE.InstancedMesh(postGeo, railMat, 80);
      const postTransform = new THREE.Object3D();
      for (let i = 0; i < 80; i += 1) {
        const a = (i / 80) * TAU;
        postTransform.position.set(r * Math.cos(a), postHeight / 2, -r * Math.sin(a));
        postTransform.updateMatrix();
        posts.setMatrixAt(i, postTransform.matrix);
        if (i % 8 === 0) {
          const reflector = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.07, 0.035, 2, 0.018), reflectorMat);
          reflector.position.set(r * Math.cos(a), topHeight - 0.06, -r * Math.sin(a));
          reflector.rotation.y = a;
          trackGroup.add(reflector);
        }
      }
      posts.castShadow = true;
      posts.receiveShadow = true;
      trackGroup.add(posts);
    });

    const treeCount = 64;
    const treeTrunk = new THREE.MeshStandardMaterial({ color: '#594b3e', roughness: 1 });
    const treeLeaves = [
      new THREE.MeshStandardMaterial({ color: '#245d50', roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: '#34745d', roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: '#517c61', roughness: 1 }),
    ];
    const trunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.78, 1, 8), treeTrunk, treeCount);
    const treeMatrices = Array.from({ length: 3 }, () => Array.from({ length: treeLeaves.length }, () => []));
    const treeTransform = new THREE.Object3D();
    for (let i = 0; i < treeCount; i += 1) {
      const angle = seededRandom() * TAU;
      const distance = 11.2 + seededRandom() * 3.8;
      const height = 1.75 + seededRandom() * 1.45;
      const palette = Math.floor(seededRandom() * treeLeaves.length);
      const x = distance * Math.cos(angle);
      const z = -distance * Math.sin(angle);
      treeTransform.position.set(x, height * 0.18, z);
      treeTransform.rotation.set(0, angle, 0);
      treeTransform.scale.set(0.095, height * 0.36, 0.095);
      treeTransform.updateMatrix();
      trunkMesh.setMatrixAt(i, treeTransform.matrix);
      const layers = [
        { y: 0.45, radius: 1.55, height: 0.72 },
        { y: 0.66, radius: 1.16, height: 0.65 },
        { y: 0.84, radius: 0.76, height: 0.58 },
      ];
      layers.forEach((layer, layerIndex) => {
        treeTransform.position.set(x, height * layer.y, z);
        treeTransform.rotation.set(0, angle + layerIndex * 0.35, 0);
        treeTransform.scale.set(layer.radius, layer.height * height, layer.radius);
        treeTransform.updateMatrix();
        treeMatrices[layerIndex][palette].push(treeTransform.matrix.clone());
      });
    }
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    forestGroup.add(trunkMesh);
    const canopyGeometry = new THREE.ConeGeometry(0.5, 1, 8);
    treeMatrices.forEach((layer, layerIndex) => {
      layer.forEach((matrices, palette) => {
        const canopy = new THREE.InstancedMesh(canopyGeometry, treeLeaves[palette], matrices.length);
        matrices.forEach((matrix, index) => canopy.setMatrixAt(index, matrix));
        canopy.castShadow = true;
        canopy.receiveShadow = true;
        forestGroup.add(canopy);
      });
    });

    const { group: car, wheelSpinners, frontWheelPivots } = makeCar();
    // Keep the vehicle dimension fixed while making its proportions believable beside the track.
    car.scale.setScalar(0.5);
    scene.add(car);
    const slipMarkCapacity = 256;
    const slipMarkLength = 0.13;
    const slipMarkGeometry = new THREE.BoxGeometry(0.065, 0.006, slipMarkLength);
    const slipMarkMaterial = new THREE.MeshStandardMaterial({ color: '#252a2b', roughness: 1 });
    const slipMarks = new THREE.InstancedMesh(slipMarkGeometry, slipMarkMaterial, slipMarkCapacity);
    slipMarks.count = 0;
    slipMarks.frustumCulled = false;
    scene.add(slipMarks);
    const markTransform = new THREE.Object3D();
    let slipMarkCount = 0;
    let slipMarkWriteIndex = 0;
    let lastSlipMarkTime = 0;
    let lastSlipMarkFadeUpdate = 0;
    const slipMarkLifetime = 2400;
    const slipMarkTimes = new Float64Array(slipMarkCapacity);
    const slipMarkBaseMatrices = Array.from({ length: slipMarkCapacity }, () => new THREE.Matrix4());
    const fadePosition = new THREE.Vector3();
    const fadeQuaternion = new THREE.Quaternion();
    const fadeScale = new THREE.Vector3();
    const fadedMatrix = new THREE.Matrix4();
    const slipArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, '#ff777e', 0.24, 0.15);
    slipArrow.visible = false;
    scene.add(slipArrow);
    const forceGroup = new THREE.Group();
    scene.add(forceGroup);
    const forceArrows = [
      { key: 'weight', tag: 'mg', color: '#ff777e', direction: new THREE.Vector3(0, -1, 0), length: 0.76, origin: new THREE.Vector3(0, 2, 1.6), labelOffset: new THREE.Vector3(-0.08, 0.02, 0), labelTangent: -0.55 },
      { key: 'normal', tag: 'N', color: '#57d8ff', direction: new THREE.Vector3(0, 1, 0), length: 0.76, origin: new THREE.Vector3(0, 2, -1.6), labelOffset: new THREE.Vector3(0.08, 0.02, 0), labelTangent: 0.55 },
      { key: 'friction', tag: 'fₛ', color: '#ffca6a', direction: new THREE.Vector3(-1, 0, 0), length: 0.54, origin: new THREE.Vector3(2.2, 0.62, 0.35), labelOffset: new THREE.Vector3(0, 0.15, 0), labelTangent: 0.68 },
      { key: 'acceleration', tag: 'a_c', color: '#76efbd', direction: new THREE.Vector3(-1, 0, 0), length: 0.62, origin: new THREE.Vector3(2.2, 1.42, -0.35), labelOffset: new THREE.Vector3(0, 0.15, 0), labelTangent: -0.68 },
    ].map((f) => {
      const arrow = makeVectorArrow(f.color);
      arrow.userData.setVector(f.direction, f.length);
      const label = makeForceLabel(f.tag, f.color);
      forceGroup.add(arrow, label);
      return { ...f, arrow, label };
    });

    let angle = 0.28;
    let slip = 0;
    let slipVelocity = 0;
    let lastSlipUpdate = 0;
    let last = performance.now();
    let previousResetToken = liveRef.current.resetToken;
    let previousCameraResetToken = liveRef.current.cameraResetToken;
    let previousCameraMode = liveRef.current.cameraMode;
    let resizeObserver;
    const resize = () => {
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    const target = new THREE.Vector3();
    const desiredCamera = new THREE.Vector3();
    const carPosition = new THREE.Vector3();
    const orbitSpherical = new THREE.Spherical();
    const activePointers = new Map();
    let orbiting = false;
    let lastPinchDistance = 0;
    let lastPointerPosition = null;
    const canvas = renderer.domElement;
    canvas.style.cursor = 'grab';
    const clampOrbit = () => {
      orbitSpherical.radius = THREE.MathUtils.clamp(orbitSpherical.radius, 5, 46);
      orbitSpherical.phi = THREE.MathUtils.clamp(orbitSpherical.phi, 0.18, 1.48);
    };
    const startOrbit = () => {
      if (orbiting) return;
      const currentLook = camera.userData.currentLook || target;
      orbitSpherical.setFromVector3(camera.position.clone().sub(currentLook));
      clampOrbit();
      orbiting = true;
    };
    const getPinchDistance = () => {
      const points = [...activePointers.values()];
      if (points.length < 2) return 0;
      return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    };
    const onPointerDown = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.pointerType === 'touch' && !liveRef.current.touchOrbit) return;
      event.preventDefault();
      startOrbit();
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      lastPointerPosition = { x: event.clientX, y: event.clientY };
      lastPinchDistance = getPinchDistance();
      canvas.classList.add('is-dragging');
      canvas.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event) => {
      if (!activePointers.has(event.pointerId)) return;
      event.preventDefault();
      const next = { x: event.clientX, y: event.clientY };
      activePointers.set(event.pointerId, next);
      if (activePointers.size >= 2) {
        const distance = getPinchDistance();
        if (lastPinchDistance > 0 && distance > 0) {
          orbitSpherical.radius *= lastPinchDistance / distance;
          clampOrbit();
        }
        lastPinchDistance = distance;
      } else if (lastPointerPosition) {
        orbitSpherical.theta -= (next.x - lastPointerPosition.x) * 0.006;
        orbitSpherical.phi -= (next.y - lastPointerPosition.y) * 0.006;
        clampOrbit();
      }
      lastPointerPosition = next;
    };
    const onPointerEnd = (event) => {
      activePointers.delete(event.pointerId);
      if (activePointers.size === 0) {
        lastPointerPosition = null;
        lastPinchDistance = 0;
        canvas.classList.remove('is-dragging');
      } else {
        lastPointerPosition = [...activePointers.values()][0];
        lastPinchDistance = getPinchDistance();
      }
    };
    const onWheel = (event) => {
      event.preventDefault();
      startOrbit();
      orbitSpherical.radius *= Math.exp(event.deltaY * 0.001);
      clampOrbit();
    };
    const onContextMenu = (event) => event.preventDefault();
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', onContextMenu);
    const worldUp = new THREE.Vector3(0, 1, 0);
    const localForward = new THREE.Vector3(0, 0, 1);
    const headingQuaternion = new THREE.Quaternion();
    const rollQuaternion = new THREE.Quaternion();
    let animationFrame;
    const animate = (now) => {
      animationFrame = requestAnimationFrame(animate);
      const elapsed = Math.min((now - last) / 1000, 0.05);
      last = now;
      const props = liveRef.current;
      if (props.cameraResetToken !== previousCameraResetToken || props.cameraMode !== previousCameraMode) {
        orbiting = false;
        activePointers.clear();
        canvas.classList.remove('is-dragging');
        previousCameraResetToken = props.cameraResetToken;
        previousCameraMode = props.cameraMode;
      }
      const frameDt = props.running ? elapsed * props.timeScale : 0;
      const physicalRadius = Math.max(props.radius, 1);
      const trackScale = Math.sqrt(physicalRadius / 60);
      trackGroup.scale.set(trackScale, 1, trackScale);
      forestGroup.scale.set(trackScale, 1, trackScale);
      scene.fog.density = 0.018 / trackScale;
      if (props.resetToken !== previousResetToken) {
        angle = 0.28;
        slip = 0;
        slipVelocity = 0;
        slipMarkCount = 0;
        slipMarkWriteIndex = 0;
        slipMarks.count = 0;
        slipMarks.instanceMatrix.needsUpdate = true;
        slipArrow.visible = false;
        lastSlipMarkTime = now;
        previousResetToken = props.resetToken;
      }
      angle += (props.speedMs / (physicalRadius + slip)) * frameDt;
      const rawRadialExcess = (props.speedMs ** 2 / physicalRadius) - props.mu * GRAVITY;
      const radialExcess = rawRadialExcess > 1e-6 ? rawRadialExcess : 0;
      if (frameDt > 0 && radialExcess > 0) {
        slipVelocity += radialExcess * frameDt;
        slip += slipVelocity * frameDt;
      } else if (frameDt > 0 && slip > 0) {
        slipVelocity = Math.max(0, slipVelocity - 2.6 * frameDt);
        slip = Math.max(0, slip - (0.65 + slipVelocity) * frameDt);
      }
      slip = Math.min(slip, 35);
      if (props.onSlip && (now - lastSlipUpdate > 120 || slip === 0)) {
        props.onSlip(slip);
        lastSlipUpdate = now;
      }

      const radialX = Math.cos(angle);
      const radialZ = -Math.sin(angle);
      const tangent = new THREE.Vector3(radialZ, 0, -radialX);
      const renderedRadius = (radius3d + Math.min(slip * 0.08, 3.0)) * trackScale;
      const visualTrackSpeed = (props.speedMs / (physicalRadius + slip)) * renderedRadius * props.timeScale;
      const markInterval = THREE.MathUtils.clamp((slipMarkLength / Math.max(visualTrackSpeed, 0.04)) * 1000, 24, 120);
      // The wheel radius is 0.24 m and the road surface is at y = -0.035 m.
      // Set the body height so all four tires touch the flat roadway.
      carPosition.set(renderedRadius * radialX, -0.06, renderedRadius * radialZ);
      car.position.copy(carPosition);
      const slipAngle = Math.min(Math.atan2(slipVelocity, Math.max(props.speedMs, 0.25)), 0.35);
      headingQuaternion.setFromAxisAngle(worldUp, angle - slipAngle);
      // Keep the body level while the tires have grip; reserve visible roll
      // for the physically computed outward slip state.
      const curveRoll = radialExcess > 0 ? Math.min((props.speedMs ** 2 / physicalRadius) * 0.018, 0.055) : 0;
      const driftRoll = Math.min(slipVelocity * 0.02, 0.1);
      rollQuaternion.setFromAxisAngle(localForward, -Math.min(curveRoll + driftRoll, 0.14));
      car.quaternion.copy(headingQuaternion).multiply(rollQuaternion);
      const steeringAngle = Math.atan2(2.6, physicalRadius) + Math.min(slipAngle * 0.75, 0.28);
      frontWheelPivots.forEach((pivot) => { pivot.rotation.y = steeringAngle; });
      const outward = new THREE.Vector3(radialX, 0, radialZ);
      slipArrow.visible = radialExcess > 0;
      if (slipArrow.visible) {
        slipArrow.position.copy(carPosition).add(new THREE.Vector3(0, 1.2, 0));
        slipArrow.setDirection(outward);
        slipArrow.setLength(Math.min(0.42 + Math.sqrt(radialExcess) * 0.32, 1.8), 0.24, 0.14);
      }
      if (frameDt > 0 && radialExcess > 0 && slipVelocity > 0.05 && now - lastSlipMarkTime > markInterval) {
        for (const side of [-1, 1]) {
          const wheelPosition = car.localToWorld(new THREE.Vector3(side * 0.58, 0, 0.72));
          markTransform.position.set(wheelPosition.x, -0.024, wheelPosition.z);
          markTransform.rotation.set(0, angle, 0);
          markTransform.updateMatrix();
          slipMarks.setMatrixAt(slipMarkWriteIndex, markTransform.matrix);
          slipMarkBaseMatrices[slipMarkWriteIndex].copy(markTransform.matrix);
          slipMarkTimes[slipMarkWriteIndex] = now;
          slipMarkWriteIndex = (slipMarkWriteIndex + 1) % slipMarkCapacity;
          slipMarkCount = Math.min(slipMarkCount + 1, slipMarkCapacity);
        }
        slipMarks.count = slipMarkCount;
        slipMarks.instanceMatrix.needsUpdate = true;
        lastSlipMarkTime = now;
      }
      if (slipMarkCount > 0 && now - lastSlipMarkFadeUpdate > 32) {
        for (let index = 0; index < slipMarkCount; index += 1) {
          const ageRatio = THREE.MathUtils.clamp((now - slipMarkTimes[index]) / slipMarkLifetime, 0, 1);
          const fade = (1 - ageRatio) ** 2;
          slipMarkBaseMatrices[index].decompose(fadePosition, fadeQuaternion, fadeScale);
          fadedMatrix.compose(fadePosition, fadeQuaternion, fadeScale.multiplyScalar(fade));
          slipMarks.setMatrixAt(index, fadedMatrix);
        }
        slipMarks.instanceMatrix.needsUpdate = true;
        lastSlipMarkFadeUpdate = now;
      }
      const cockpitView = props.cameraMode === 'cockpit';
      car.userData.cockpitHide.forEach((part) => { part.visible = !cockpitView; });
      car.userData.cockpitOnly.forEach((part) => { part.visible = cockpitView; });
      for (const wheel of wheelSpinners) wheel.rotation.x += frameDt * props.speedMs * 0.22;

      forceGroup.visible = props.showForces;
      for (const item of forceArrows) {
        const origin = car.localToWorld(item.origin.clone());
        let dir = item.direction.clone();
        if (item.key === 'friction' || item.key === 'acceleration') {
          dir.set(-radialX, 0, -radialZ);
        }
        item.arrow.position.copy(origin);
        const demandRatio = (props.speedMs ** 2 / physicalRadius) / (props.mu * GRAVITY);
        const scale = item.key === 'friction' ? Math.min(demandRatio, 1) : item.key === 'acceleration' ? Math.min(demandRatio, 1.3) : 1;
        item.arrow.visible = (item.key !== 'friction' && item.key !== 'acceleration') || demandRatio > 0.001;
        item.arrow.userData.setVector(dir.normalize(), item.length * scale);
        item.label.visible = item.arrow.visible;
        item.label.position.copy(origin).addScaledVector(dir, item.length * scale * 0.42).addScaledVector(tangent, item.labelTangent).add(item.labelOffset);
      }

      const mode = props.cameraMode;
      if (mode === 'cockpit') {
        const forward = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
        desiredCamera.copy(car.localToWorld(new THREE.Vector3(0, 0.96, 0.12)));
        target.copy(desiredCamera).addScaledVector(forward, 20).add(new THREE.Vector3(0, -2.8, 0));
      } else if (mode === 'overview') {
        desiredCamera.set(14.5 * trackScale, 13.5 * trackScale, 18.5 * trackScale);
        target.set(0, 0.8 * trackScale, 0);
      } else {
        // Chase view keeps a fixed camera distance so radius changes do not resize the car on screen.
        desiredCamera.copy(carPosition).addScaledVector(outward, 4.6).addScaledVector(tangent, -3.0).add(new THREE.Vector3(0, 3.2, 0));
        target.copy(carPosition).add(new THREE.Vector3(0, 0.45, 0));
      }
      if (orbiting) desiredCamera.setFromSpherical(orbitSpherical).add(target);
      camera.position.lerp(desiredCamera, 1 - Math.exp(-elapsed * (orbiting ? 9 : 2.3)));
      const currentLook = camera.userData.currentLook || new THREE.Vector3(0, 0, 0);
      currentLook.lerp(target, 1 - Math.exp(-elapsed * (orbiting ? 9 : 3.1)));
      camera.userData.currentLook = currentLook;
      camera.lookAt(currentLook);
      renderer.render(scene, camera);
    };
    animate(performance.now());

    return () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerEnd);
      canvas.removeEventListener('pointercancel', onPointerEnd);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      renderer.dispose();
      renderer.domElement.remove();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          materials.forEach((mat) => { mat.map?.dispose(); mat.dispose(); });
        }
      });
    };
  }, []);

  return <div className={`scene-canvas${touchOrbit ? ' touch-orbit-enabled' : ''}`} ref={hostRef} aria-label="汽車在水平圓形彎道上的即時 3D 物理模擬" />;
}
