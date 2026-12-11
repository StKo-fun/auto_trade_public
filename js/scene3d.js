function createGlowTexture(innerColor, midColor) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0.0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, innerColor);
  g.addColorStop(0.55, midColor);
  g.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return c;
}

function getSignalEvents() {
  const data = window.__AUTO_TRADE_DATA__ || {};
  const td = Array.isArray(data.tdnet_feed) ? data.tdnet_feed : [];
  const nw = Array.isArray(data.news_feed) ? data.news_feed : [];
  const combined = [...td.slice(0, 14), ...nw.slice(0, 14)];
  return combined
    .filter((x) => Math.abs(Number(x.impact_score || 0)) >= 2)
    .slice(0, 20);
}

function start2DFallback(canvas) {
  const ctx = canvas.getContext("2d");
  let w = (canvas.width = window.innerWidth);
  let h = (canvas.height = window.innerHeight);
  window.addEventListener("resize", () => {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  });

  const stars = Array.from({ length: 260 }, () => ({
    x: (Math.random() - 0.5) * 2.2,
    y: (Math.random() - 0.5) * 2.2,
    z: Math.random() * 2 + 0.2,
    r: Math.random() * 1.8 + 0.5,
    hue: Math.random() > 0.7 ? "#f8fafc" : "#6ee7ff",
  }));

  let t = 0;
  function frame() {
    if (document.hidden) {
      requestAnimationFrame(frame);
      return;
    }
    t += 0.004;
    ctx.fillStyle = "rgba(3, 7, 18, 0.35)";
    ctx.fillRect(0, 0, w, h);

    // Orbital ring hint
    ctx.save();
    ctx.translate(w * 0.5, h * 0.42);
    ctx.rotate(-0.32);
    ctx.strokeStyle = "rgba(110, 231, 255, 0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.min(w, h) * 0.28, Math.min(w, h) * 0.1, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    for (const s of stars) {
      s.z -= 0.002;
      if (s.z <= 0.1) s.z = 2.2;
      const px = w * 0.5 + (s.x / s.z) * w * 0.45 + Math.sin(t + s.y * 2) * 8;
      const py = h * 0.48 + (s.y / s.z) * h * 0.45;
      const rad = s.r / s.z;
      ctx.beginPath();
      ctx.fillStyle = s.hue;
      ctx.globalAlpha = Math.min(0.95, 1.3 - s.z * 0.5);
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  frame();
}

async function initThreeCosmos() {
  const canvas = document.getElementById("cosmos-canvas");
  if (!canvas) return;

  try {
    const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js");

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x030712, 0.014);

    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 220);
    camera.position.set(0, 3.5, 29);

    const rootGroup = new THREE.Group();
    rootGroup.position.set(0, 1.5, 0);
    scene.add(rootGroup);

    // 1) Deep Starfield + Orbital Particle Cloud (1,900 glowing particles)
    const particleCount = 1900;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const cCyan = new THREE.Color(0x6ee7ff);
    const cBlue = new THREE.Color(0x3b82f6);
    const cWhite = new THREE.Color(0xf8fafc);

    for (let i = 0; i < particleCount; i++) {
      const idx = i * 3;
      if (i < 1150) {
        // Spiral galactic disk aligned with orbital plane
        const angle = (i * 0.13) + (Math.random() * 0.65);
        const radius = 5.5 + Math.pow(Math.random(), 0.72) * 34;
        positions[idx] = Math.cos(angle) * radius;
        positions[idx + 1] = (Math.random() - 0.5) * (2.6 + radius * 0.06);
        positions[idx + 2] = Math.sin(angle) * radius;
      } else {
        // Outer volumetric star halo
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 18 + Math.random() * 52;
        positions[idx] = r * Math.sin(phi) * Math.cos(theta);
        positions[idx + 1] = r * Math.cos(phi);
        positions[idx + 2] = r * Math.sin(phi) * Math.sin(theta);
      }

      const roll = Math.random();
      const col = roll > 0.78 ? cWhite : (roll > 0.35 ? cCyan : cBlue);
      colors[idx] = col.r;
      colors[idx + 1] = col.g;
      colors[idx + 2] = col.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const glowTex = new THREE.CanvasTexture(createGlowTexture("rgba(110,231,255,0.85)", "rgba(59,130,246,0.22)"));
    const pMat = new THREE.PointsMaterial({
      size: 0.55,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const starCloud = new THREE.Points(pGeo, pMat);
    rootGroup.add(starCloud);

    // 2) Central Astral 4-Point Star & Tilted Glowing Orbital Ring (inspired by IMG_6408.PNG)
    const starShape = new THREE.Shape();
    const outerR = 3.2;
    const innerR = 0.52;
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 4;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();

    const starCoreGeo = new THREE.ShapeGeometry(starShape);
    const starCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const starCore = new THREE.Mesh(starCoreGeo, starCoreMat);
    rootGroup.add(starCore);

    const ringGeo = new THREE.TorusGeometry(9.4, 0.11, 16, 140);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orbitalRing = new THREE.Mesh(ringGeo, ringMat);
    orbitalRing.rotation.x = Math.PI * 0.42;
    orbitalRing.rotation.y = -0.34;
    rootGroup.add(orbitalRing);

    const outerRingGeo = new THREE.TorusGeometry(15.5, 0.045, 12, 160);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI * 0.58;
    outerRing.rotation.y = 0.28;
    rootGroup.add(outerRing);

    // 3) Data-Driven Signal Beacons (Positive = Emerald, Negative = Coral)
    const signalGroup = new THREE.Group();
    rootGroup.add(signalGroup);

    const posTex = new THREE.CanvasTexture(createGlowTexture("rgba(52,211,153,0.95)", "rgba(16,185,129,0.28)"));
    const negTex = new THREE.CanvasTexture(createGlowTexture("rgba(251,113,133,0.95)", "rgba(244,63,94,0.28)"));

    function rebuildSignalNodes() {
      while (signalGroup.children.length > 0) {
        const ch = signalGroup.children.pop();
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) ch.material.dispose();
      }
      const events = getSignalEvents();
      const lineVerts = [];
      events.forEach((ev, idx) => {
        const score = Number(ev.impact_score || 0);
        const angle = (idx / Math.max(events.length, 1)) * Math.PI * 2;
        const radius = 9.4 + (idx % 3) * 2.2;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle * 2) * 1.4;
        const z = Math.sin(angle) * radius;

        const spMat = new THREE.SpriteMaterial({
          map: score >= 0 ? posTex : negTex,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(spMat);
        const sz = 0.9 + Math.min(Math.abs(score), 5) * 0.22;
        sp.scale.set(sz, sz, 1);
        sp.position.set(x, y, z);
        signalGroup.add(sp);
        lineVerts.push(0, 0, 0, x, y, z);
      });

      if (lineVerts.length > 0) {
        const lGeo = new THREE.BufferGeometry();
        lGeo.setAttribute("position", new THREE.Float32BufferAttribute(lineVerts, 3));
        const lMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.12,
          blending: THREE.AdditiveBlending,
        });
        signalGroup.add(new THREE.LineSegments(lGeo, lMat));
      }
    }

    rebuildSignalNodes();
    window.addEventListener("autotrade-data-updated", rebuildSignalNodes);

    // Interactive parallax & scroll depth
    let targetX = 0;
    let targetY = 0;
    window.addEventListener("mousemove", (e) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 3.4;
      targetY = -(e.clientY / window.innerHeight - 0.5) * 2.0;
    });

    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      if (document.hidden) return;
      const t = clock.getElapsedTime();
      const scrollRatio = Math.min(window.scrollY / 2400, 1);

      starCloud.rotation.y = t * 0.032;
      orbitalRing.rotation.z = t * 0.11;
      outerRing.rotation.z = -t * 0.06;
      signalGroup.rotation.y = t * 0.055;
      starCore.rotation.z = Math.sin(t * 0.35) * 0.08;
      const pulse = 1.0 + Math.sin(t * 1.8) * 0.06;
      starCore.scale.set(pulse, pulse, 1);

      camera.position.x += (targetX - camera.position.x) * 0.04;
      camera.position.y += (3.5 + targetY - scrollRatio * 2.6 - camera.position.y) * 0.04;
      camera.position.z += (29 - scrollRatio * 7.5 - camera.position.z) * 0.04;
      camera.lookAt(0, 0.5, 0);

      renderer.render(scene, camera);
    }
    animate();
  } catch (err) {
    console.warn("WebGL Three.js unavailable, falling back to 2D particle field:", err);
    start2DFallback(canvas);
  }
}

initThreeCosmos();
