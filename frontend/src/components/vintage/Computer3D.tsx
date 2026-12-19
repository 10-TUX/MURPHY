import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

interface Computer3DProps {
  inspectMode: boolean;
  isBusy?: boolean;
}

/** Generate a crisp procedural matte PCB texture with copper/silver traces */
function createPcbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  ctx.fillStyle = "#1c211a";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle circuit grid
  ctx.strokeStyle = "#2b3526";
  ctx.lineWidth = 1;
  for (let i = 0; i < 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Acid-lime & copper traces
  const traces = [
    [32, 64, 160, 64, 192, 96, 360, 96],
    [48, 128, 140, 128, 180, 168, 440, 168],
    [48, 224, 210, 224, 240, 196, 468, 196],
    [80, 300, 180, 300, 210, 330, 420, 330],
    [64, 380, 240, 380, 272, 348, 456, 348],
    [96, 448, 300, 448, 332, 416, 480, 416],
  ];
  traces.forEach((pts, idx) => {
    ctx.strokeStyle = idx % 2 === 0 ? "#6a8a35" : "#9c6d3b";
    ctx.lineWidth = idx % 3 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) {
      ctx.lineTo(pts[i], pts[i + 1]);
    }
    ctx.stroke();

    // Solder pad vias
    ctx.fillStyle = "#c8cfba";
    ctx.beginPath();
    ctx.arc(pts[0], pts[1], 4, 0, Math.PI * 2);
    ctx.arc(pts[pts.length - 2], pts[pts.length - 1], 4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Silkscreen accent bus
  ctx.strokeStyle = "#8ab824";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(20, 20, 472, 472);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Generate a curved dark CRT screen face reflection texture */
function createScreenReflectionTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const grad = ctx.createRadialGradient(210, 145, 20, 256, 192, 310);
  grad.addColorStop(0, "#465848");
  grad.addColorStop(0.55, "#232e24");
  grad.addColorStop(1, "#0f1410");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 384);

  // Subtle scanlines
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  for (let y = 0; y < 384; y += 4) {
    ctx.fillRect(0, y, 512, 1.5);
  }

  // Diagonal softbox sheen
  const sheen = ctx.createLinearGradient(0, 0, 320, 260);
  sheen.addColorStop(0, "rgba(220, 240, 200, 0.14)");
  sheen.addColorStop(0.4, "rgba(220, 240, 200, 0.04)");
  sheen.addColorStop(1, "rgba(220, 240, 200, 0)");
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(310, 0);
  ctx.lineTo(130, 384);
  ctx.lineTo(0, 384);
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function Computer3D({ inspectMode, isBusy = false }: Computer3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const inspectRef = useRef(inspectMode);
  const busyRef = useRef(isBusy);

  useEffect(() => {
    inspectRef.current = inspectMode;
  }, [inspectMode]);

  useEffect(() => {
    busyRef.current = isBusy;
  }, [isBusy]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = container.clientWidth || 620;
    const height = container.clientHeight || 560;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Soft studio HDR-like reflections matching Blender Cycles look
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    const defaultCamPos = new THREE.Vector3(0, 0.06, 7.25);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 4.6;
    controls.maxDistance = 10.8;
    controls.enabled = inspectRef.current;

    // ── Studio Lighting ────────────────────────────────────
    scene.add(new THREE.AmbientLight(0xf1f5e4, 0.45));

    const keyLight = new THREE.DirectionalLight(0xfffdf0, 2.1);
    keyLight.position.set(4.5, 6.2, 6.4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc9ff6b, 1.5);
    rimLight.position.set(-5.2, 3.0, -4.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xcfd9c6, 0.95);
    fillLight.position.set(-4.5, -1.5, 4.8);
    scene.add(fillLight);

    const bottomBounce = new THREE.DirectionalLight(0x949d7d, 0.6);
    bottomBounce.position.set(0, -5, 2);
    scene.add(bottomBounce);

    // ── Materials ──────────────────────────────────────────
    const clearAcrylicMat = new THREE.MeshPhysicalMaterial({
      color: 0xe3ebd2,
      transparent: true,
      opacity: 0.27,
      roughness: 0.09,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.49,
      reflectivity: 0.92,
      envMapIntensity: 1.65,
      depthWrite: false,
    });

    const acrylicEdgeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8f0d8,
      transparent: true,
      opacity: 0.56,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.45,
    });

    const acidLimeMat = new THREE.MeshPhysicalMaterial({
      color: 0x99d921,
      emissive: 0x3a6106,
      emissiveIntensity: 0.34,
      transparent: true,
      opacity: 0.72,
      roughness: 0.18,
      metalness: 0.06,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    });

    const darkChassisMat = new THREE.MeshStandardMaterial({
      color: 0x1b2019,
      roughness: 0.62,
      metalness: 0.22,
    });

    const brushedMetalMat = new THREE.MeshStandardMaterial({
      color: 0xc9d0c0,
      roughness: 0.24,
      metalness: 0.88,
    });

    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xc27038,
      roughness: 0.28,
      metalness: 0.82,
    });

    const orangeButtonMat = new THREE.MeshStandardMaterial({
      color: 0xe8561e,
      emissive: 0x451203,
      emissiveIntensity: 0.2,
      roughness: 0.3,
      metalness: 0.12,
    });

    const pcbTexture = createPcbTexture();
    const pcbMat = new THREE.MeshStandardMaterial({
      map: pcbTexture,
      roughness: 0.52,
      metalness: 0.25,
    });

    const screenTexture = createScreenReflectionTexture();
    const screenMat = new THREE.MeshPhysicalMaterial({
      map: screenTexture,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    // ── Computer Root Group ────────────────────────────────
    const rig = new THREE.Group();
    scene.add(rig);

    // 1. Main clear polycarbonate outer housing
    const bodyW = 3.74;
    const bodyH = 3.72;
    const bodyD = 2.38;
    const outerShell = new THREE.Mesh(
      new RoundedBoxGeometry(bodyW, bodyH, bodyD, 6, 0.26),
      clearAcrylicMat,
    );
    rig.add(outerShell);

    // Subtle crisp wireframe edge lines for CAD/Blender bevel legibility
    const edgeGeo = new THREE.EdgesGeometry(
      new RoundedBoxGeometry(bodyW + 0.008, bodyH + 0.008, bodyD + 0.008, 3, 0.26),
      28,
    );
    const edgeLines = new THREE.LineSegments(
      edgeGeo,
      new THREE.LineBasicMaterial({
        color: 0xf4f8e8,
        transparent: true,
        opacity: 0.22,
      }),
    );
    rig.add(edgeLines);

    // 2. Front bevelled acrylic monitor bezel (surrounding the screen cavity)
    const bezelZ = bodyD / 2 - 0.04;
    const bezelBars: Array<[number, number, number, number, number, number]> = [
      // Top, Bottom, Left, Right frame bars
      [3.58, 0.24, 0.24, 0, 1.72, bezelZ],
      [3.58, 0.26, 0.24, 0, -0.78, bezelZ],
      [0.24, 2.74, 0.24, -1.67, 0.47, bezelZ],
      [0.24, 2.74, 0.24, 1.67, 0.47, bezelZ],
    ];
    for (const [bw, bh, bd, bx, by, bz] of bezelBars) {
      const bar = new THREE.Mesh(
        new RoundedBoxGeometry(bw, bh, bd, 4, 0.07),
        acrylicEdgeMat,
      );
      bar.position.set(bx, by, bz);
      rig.add(bar);
    }

    // Inner chrome bezel rim around screen glass
    const trimBars: Array<[number, number, number, number, number, number]> = [
      [3.16, 0.07, 0.16, 0, 1.58, bezelZ - 0.04],
      [3.16, 0.07, 0.16, 0, -0.64, bezelZ - 0.04],
      [0.07, 2.28, 0.16, -1.55, 0.47, bezelZ - 0.04],
      [0.07, 2.28, 0.16, 1.55, 0.47, bezelZ - 0.04],
    ];
    for (const [tw, th, td, tx, ty, tz] of trimBars) {
      const trim = new THREE.Mesh(
        new RoundedBoxGeometry(tw, th, td, 2, 0.02),
        brushedMetalMat,
      );
      trim.position.set(tx, ty, tz);
      rig.add(trim);
    }

    // Recessed dark CRT screen glass panel (visible in 3D inspect mode)
    const screenGlass = new THREE.Mesh(
      new RoundedBoxGeometry(3.04, 2.16, 0.1, 3, 0.05),
      screenMat,
    );
    screenGlass.position.set(0, 0.47, bezelZ - 0.14);
    rig.add(screenGlass);

    // 3. Internal acid-lime polycarbonate chassis frame & brackets
    const leftBracket = new THREE.Mesh(
      new RoundedBoxGeometry(0.14, 2.6, 1.85, 3, 0.05),
      acidLimeMat,
    );
    leftBracket.position.set(-1.58, 0.12, -0.04);
    rig.add(leftBracket);

    const rightBracket = new THREE.Mesh(
      new RoundedBoxGeometry(0.14, 2.6, 1.85, 3, 0.05),
      acidLimeMat,
    );
    rightBracket.position.set(1.58, 0.12, -0.04);
    rig.add(rightBracket);

    const topRail = new THREE.Mesh(
      new RoundedBoxGeometry(3.2, 0.12, 0.42, 3, 0.04),
      acidLimeMat,
    );
    topRail.position.set(0, 1.52, -0.45);
    rig.add(topRail);

    const midTray = new THREE.Mesh(
      new RoundedBoxGeometry(3.32, 0.1, 2.02, 3, 0.03),
      acidLimeMat,
    );
    midTray.position.set(0, -0.82, -0.04);
    rig.add(midTray);

    // 4. Internal CRT glass funnel + copper deflection coil
    const crtGroup = new THREE.Group();
    crtGroup.position.set(0, 0.48, -0.2);

    const crtFunnel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.28, 1.15, 24),
      darkChassisMat,
    );
    crtFunnel.rotation.x = Math.PI / 2;
    crtFunnel.position.z = 0.28;
    crtGroup.add(crtFunnel);

    const copperYoke = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.095, 16, 28),
      copperMat,
    );
    copperYoke.position.z = -0.22;
    crtGroup.add(copperYoke);

    const neckGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.62, 20),
      clearAcrylicMat,
    );
    neckGlass.rotation.x = Math.PI / 2;
    neckGlass.position.z = -0.52;
    crtGroup.add(neckGlass);

    const neckCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.23, 0.08, 20),
      pcbMat,
    );
    neckCap.rotation.x = Math.PI / 2;
    neckCap.position.z = -0.84;
    crtGroup.add(neckCap);

    rig.add(crtGroup);

    // 5. Internal vertical & horizontal PCB motherboards with chips & capacitors
    const basePcb = new THREE.Mesh(
      new RoundedBoxGeometry(3.12, 0.08, 1.9, 2, 0.02),
      pcbMat,
    );
    basePcb.position.set(0, -1.62, -0.05);
    rig.add(basePcb);

    const sidePcb = new THREE.Mesh(
      new RoundedBoxGeometry(0.08, 1.95, 1.55, 2, 0.02),
      pcbMat,
    );
    sidePcb.position.set(1.24, 0.25, -0.22);
    rig.add(sidePcb);

    // Microchips on side PCB
    const chipCoords: Array<[number, number, number, number]> = [
      [0.42, 0.42, 0.18, -0.18],
      [0.24, 0.34, 0.64, -0.56],
      [0.22, 0.28, -0.34, 0.12],
      [0.32, 0.22, -0.32, -0.42],
    ];
    for (const [ch, cd, cy, cz] of chipCoords) {
      const chip = new THREE.Mesh(
        new RoundedBoxGeometry(0.11, ch, cd, 2, 0.015),
        darkChassisMat,
      );
      chip.position.set(1.16, cy, cz);
      rig.add(chip);
    }

    // Metallic capacitors on side PCB
    for (let i = 0; i < 5; i++) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.18, 14),
        brushedMetalMat,
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.set(1.13, -0.56 + (i % 2) * 0.18, -0.78 + i * 0.22);
      rig.add(cap);
    }

    // Grey ribbon cable sweeping from PCB to drive deck
    const ribbonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.15, -0.3, 0.4),
      new THREE.Vector3(0.92, -0.82, 0.56),
      new THREE.Vector3(0.45, -1.16, 0.65),
    ]);
    const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 18, 0.045, 6, false);
    const ribbon = new THREE.Mesh(
      ribbonGeo,
      new THREE.MeshStandardMaterial({
        color: 0x8b9086,
        roughness: 0.72,
        metalness: 0.08,
      }),
    );
    ribbon.scale.set(1, 0.35, 1.8);
    rig.add(ribbon);

    // 6. Front lower deck: Acid-lime cassette bay + Floppy drive + Tactile buttons
    const deckY = -1.28;
    const deckZ = bodyD / 2 - 0.16;

    // Left: Acid-lime cassette bay housing
    const cassetteFrame = new THREE.Mesh(
      new RoundedBoxGeometry(1.48, 0.74, 0.34, 4, 0.06),
      acidLimeMat,
    );
    cassetteFrame.position.set(-0.92, deckY, deckZ);
    rig.add(cassetteFrame);

    const cassetteInner = new THREE.Mesh(
      new RoundedBoxGeometry(1.22, 0.46, 0.2, 2, 0.03),
      darkChassisMat,
    );
    cassetteInner.position.set(-0.92, deckY, deckZ + 0.06);
    rig.add(cassetteInner);

    // Spinning cassette reels
    const reels: THREE.Mesh[] = [];
    for (const offsetX of [-1.24, -0.6]) {
      const reel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.06, 8),
        brushedMetalMat,
      );
      reel.rotation.x = Math.PI / 2;
      reel.position.set(offsetX, deckY, deckZ + 0.16);
      rig.add(reel);
      reels.push(reel);
    }

    // Right: Floppy drive faceplate & slot
    const floppyBay = new THREE.Mesh(
      new RoundedBoxGeometry(1.52, 0.32, 0.32, 3, 0.04),
      acrylicEdgeMat,
    );
    floppyBay.position.set(0.84, deckY + 0.18, deckZ);
    rig.add(floppyBay);

    const floppySlot = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.065, 0.12),
      darkChassisMat,
    );
    floppySlot.position.set(0.84, deckY + 0.18, deckZ + 0.13);
    rig.add(floppySlot);

    // Bottom tactile buttons row (silver + safety-orange power button)
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(
        new RoundedBoxGeometry(0.24, 0.14, 0.18, 3, 0.03),
        brushedMetalMat,
      );
      btn.position.set(0.22 + i * 0.34, deckY - 0.2, deckZ + 0.09);
      rig.add(btn);
    }

    const powerBtn = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.16, 0.2, 3, 0.04),
      orangeButtonMat,
    );
    powerBtn.position.set(1.34, deckY - 0.2, deckZ + 0.1);
    rig.add(powerBtn);

    // Glowing acid-lime status LED beside floppy drive
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xb6ff2e,
      emissive: 0xa6f51b,
      emissiveIntensity: 2.2,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), ledMat);
    led.position.set(-0.08, deckY - 0.2, deckZ + 0.15);
    rig.add(led);

    // 7. Side cooling louver ribs
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const rib = new THREE.Mesh(
          new RoundedBoxGeometry(0.06, 0.9, 0.06, 2, 0.015),
          acrylicEdgeMat,
        );
        rib.position.set(side * (bodyW / 2 - 0.01), 0.72, -0.58 + i * 0.16);
        rig.add(rib);
      }
    }

    // 8. Silver hex corner screws (front & rear)
    for (const sx of [-1.62, 1.62]) {
      for (const sy of [-1.62, 1.62]) {
        for (const sz of [bodyD / 2 + 0.01, -bodyD / 2 - 0.01]) {
          const screw = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.05, 0.04, 6),
            brushedMetalMat,
          );
          screw.rotation.x = Math.PI / 2;
          screw.position.set(sx, sy, sz);
          rig.add(screw);
        }
      }
    }

    // 9. Rear spinning cooling fan + IO ports (visible when orbiting!)
    const fanGroup = new THREE.Group();
    fanGroup.position.set(-0.55, 0.45, -bodyD / 2 + 0.06);

    const fanShroud = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.08, 12, 28),
      darkChassisMat,
    );
    fanGroup.add(fanShroud);

    const bladesGroup = new THREE.Group();
    const fanHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16),
      acidLimeMat,
    );
    fanHub.rotation.x = Math.PI / 2;
    bladesGroup.add(fanHub);

    for (let i = 0; i < 7; i++) {
      const blade = new THREE.Mesh(
        new RoundedBoxGeometry(0.15, 0.42, 0.03, 2, 0.01),
        darkChassisMat,
      );
      const angle = (i / 7) * Math.PI * 2;
      blade.position.set(Math.cos(angle) * 0.3, Math.sin(angle) * 0.3, 0);
      blade.rotation.z = angle - Math.PI / 2;
      blade.rotation.y = 0.45;
      bladesGroup.add(blade);
    }
    fanGroup.add(bladesGroup);
    rig.add(fanGroup);

    // Rear IO ports
    const ioPlate = new THREE.Mesh(
      new RoundedBoxGeometry(1.4, 0.6, 0.08, 2, 0.02),
      acidLimeMat,
    );
    ioPlate.position.set(0.75, -1.05, -bodyD / 2 + 0.05);
    rig.add(ioPlate);

    for (let i = 0; i < 3; i++) {
      const port = new THREE.Mesh(
        new RoundedBoxGeometry(0.28, 0.18, 0.14, 2, 0.02),
        brushedMetalMat,
      );
      port.position.set(0.35 + i * 0.38, -1.05, -bodyD / 2 + 0.01);
      rig.add(port);
    }

    // 10. Rubber feet under chassis
    for (const fx of [-1.35, 1.35]) {
      for (const fz of [-0.82, 0.82]) {
        const foot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.2, 0.12, 16),
          darkChassisMat,
        );
        foot.position.set(fx, -bodyH / 2 - 0.04, fz);
        rig.add(foot);
      }
    }

    // ── Pointer micro-tilt when front-facing ───────────────
    let targetRotX = 0;
    let targetRotY = 0;
    const handlePointerMove = (event: globalThis.PointerEvent) => {
      if (inspectRef.current) return;
      const nx = (event.clientX / window.innerWidth) * 2 - 1;
      const ny = (event.clientY / window.innerHeight) * 2 - 1;
      targetRotY = nx * 0.065;
      targetRotX = ny * 0.045;
    };
    window.addEventListener("pointermove", handlePointerMove);

    // ── Resize observer ────────────────────────────────────
    const handleResize = () => {
      if (!container) return;
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw === 0 || nh === 0) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // ── Animation Loop ─────────────────────────────────────
    const clock = new THREE.Clock();
    let frameId = 0;
    let prevInspect = inspectRef.current;
    let glideGoal: THREE.Vector3 | null = null;
    const zeroTarget = new THREE.Vector3(0, 0, 0);

    controls.addEventListener("start", () => {
      glideGoal = null;
    });

    const animate = () => {
      frameId = window.requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const inspecting = inspectRef.current;

      if (inspecting !== prevInspect) {
        prevInspect = inspecting;
        if (inspecting) {
          glideGoal = new THREE.Vector3(3.9, 1.9, 5.1);
          rig.rotation.set(0, 0, 0);
        } else {
          glideGoal = defaultCamPos.clone();
        }
      }

      controls.enabled = inspecting;

      if (glideGoal) {
        camera.position.lerp(glideGoal, 0.1);
        controls.target.lerp(zeroTarget, 0.14);
        camera.lookAt(controls.target);
        if (camera.position.distanceTo(glideGoal) < 0.04) {
          camera.position.copy(glideGoal);
          controls.target.copy(zeroTarget);
          glideGoal = null;
        }
      } else if (!inspecting) {
        rig.rotation.y += (targetRotY - rig.rotation.y) * 0.06;
        rig.rotation.x += (targetRotX - rig.rotation.x) * 0.06;
      }

      if (inspecting && !glideGoal) {
        controls.update();
      }

      // Living hardware details: cooling fan, cassette reels, LED pulse, gentle hover
      const speedMult = busyRef.current ? 4.5 : 1.0;
      bladesGroup.rotation.z -= 0.045 * speedMult;
      for (const reel of reels) {
        reel.rotation.y -= 0.02 * speedMult;
      }
      ledMat.emissiveIntensity =
        (busyRef.current ? 2.6 : 1.4) + Math.sin(elapsed * (busyRef.current ? 8 : 2.6)) * 0.55;
      rig.position.y = Math.sin(elapsed * 1.15) * 0.045;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("pointermove", handlePointerMove);
      resizeObserver.disconnect();
      controls.dispose();
      envTarget.dispose();
      pcbTexture.dispose();
      screenTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="computer3d-canvas" />;
}

export default Computer3D;
