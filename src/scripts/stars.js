// Animated star field behind every page. Runs once per page load.
(function () {
    const canvas = document.getElementById('stars');
    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const MAX_DPR = 2;
    const IDLE_FRAME_MS = 33;   // ~30fps while nothing but slow drift/twinkle is happening
    const PAD = 60;             // star field extends past the viewport so parallax never shows edges
    const GROUPS_PER_LAYER = 6; // stars in a group share a twinkle phase -> one fill per group per frame

    // Depth layers, far -> near. `parallax` = max px shift from the pointer, `drift` = px/ms.
    const LAYERS = [
        { share: 0.62, radius: 0.5, alpha: [0.15, 0.40], parallax: 6, drift: 0.0015, scroll: 0.02 },
        { share: 0.28, radius: 0.8, alpha: [0.25, 0.60], parallax: 14, drift: 0.0040, scroll: 0.05 },
        { share: 0.10, radius: 1.2, alpha: [0.40, 0.80], parallax: 28, drift: 0.0090, scroll: 0.10 }
    ];
    const NEBULA_PARALLAX = 3;
    const NEBULA_SCALE = 0.25;  // nebula is rendered at quarter size and scaled up (soft anyway)
    const NEBULA_MARGIN = 80;

    let W = 0, H = 0, dpr = 1;
    let layers = [], nebula = null, shooters = [];
    let rafId = 0, last = 0, nextShooter = 0, resizeTimer = 0;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };  // eased + target, each in -1..1

    const rand = (min, max) => min + Math.random() * (max - min);
    const wrap = (v, size) => ((v % size) + size) % size;

    function buildStars() {
        const total = Math.floor(W * H / 2200);
        layers = LAYERS.map((cfg) => {
            const groups = Array.from({ length: GROUPS_PER_LAYER }, () => ({
                pts: [],
                alpha: rand(cfg.alpha[0], cfg.alpha[1]),
                speed: rand(0.00012, 0.00048),   // twinkle, radians per ms
                offset: rand(0, Math.PI * 2)
            }));
            const count = Math.floor(total * cfg.share);
            for (let i = 0; i < count; i++) {
                const g = groups[(Math.random() * GROUPS_PER_LAYER) | 0];
                g.pts.push(Math.random() * (W + PAD * 2), Math.random() * (H + PAD * 2));
            }
            return { cfg, groups };
        });
    }

    function buildNebula() {
        const nw = Math.ceil((W + NEBULA_MARGIN * 2) * NEBULA_SCALE);
        const nh = Math.ceil((H + NEBULA_MARGIN * 2) * NEBULA_SCALE);
        nebula = document.createElement('canvas');
        nebula.width = nw;
        nebula.height = nh;
        const n = nebula.getContext('2d');

        // A few very faint, large colour washes. Low alpha keeps it a hint, not a feature.
        const pal = ['80, 100, 150', '110, 120, 160', '70, 90, 130']; // cool slate
        const blobs = [
            { x: 0.22, y: 0.30, r: 0.55, c: pal[0], a: 0.07 },
            { x: 0.80, y: 0.72, r: 0.60, c: pal[1], a: 0.06 },
            { x: 0.55, y: 0.10, r: 0.40, c: pal[2], a: 0.04 }
        ];
        for (const b of blobs) {
            const cx = b.x * nw, cy = b.y * nh, r = b.r * Math.max(nw, nh);
            const g = n.createRadialGradient(cx, cy, 0, cx, cy, r);
            g.addColorStop(0, `rgba(${b.c}, ${b.a})`);
            g.addColorStop(1, `rgba(${b.c}, 0)`);
            n.fillStyle = g;
            n.fillRect(0, 0, nw, nh);
        }
    }

    function resize() {
        const newW = window.innerWidth;
        const newH = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

        canvas.width = Math.round(newW * dpr);
        canvas.height = Math.round(newH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Mobile browsers fire resize when the address bar shows/hides (small height change).
        // Only scatter new stars when the width changes or the height changes a lot.
        const needsRebuild = !layers.length || newW !== W || Math.abs(newH - H) > 200;
        W = newW;
        H = newH;
        if (needsRebuild) {
            buildStars();
            buildNebula();
        }

        if (reduceMotion.matches) drawStatic();
    }

    function drawNebula(now, ox, oy) {
        const driftX = Math.sin(now * 0.00002) * 18;
        const driftY = Math.cos(now * 0.000016) * 12;
        ctx.drawImage(
            nebula,
            -NEBULA_MARGIN + ox * NEBULA_PARALLAX + driftX,
            -NEBULA_MARGIN + oy * NEBULA_PARALLAX + driftY,
            nebula.width / NEBULA_SCALE,
            nebula.height / NEBULA_SCALE
        );
    }

    function drawLayer(layer, now, px, py, scrollY, fixedTwinkle) {
        const { cfg, groups } = layer;
        const fieldW = W + PAD * 2;
        const fieldH = H + PAD * 2;
        const shiftX = px * cfg.parallax + now * cfg.drift;
        const shiftY = py * cfg.parallax - scrollY * cfg.scroll - now * cfg.drift * 0.35;
        const r = cfg.radius;

        for (const g of groups) {
            const tw = fixedTwinkle ?? 0.5 + 0.5 * Math.sin(now * g.speed + g.offset);
            ctx.globalAlpha = g.alpha * tw;
            ctx.beginPath();
            for (let i = 0; i < g.pts.length; i += 2) {
                const x = wrap(g.pts[i] + shiftX, fieldW) - PAD;
                const y = wrap(g.pts[i + 1] + shiftY, fieldH) - PAD;
                ctx.moveTo(x + r, y);
                ctx.arc(x, y, r, 0, Math.PI * 2);
            }
            ctx.fill();
        }
    }

    function drawScene(now, px, py, scrollY, fixedTwinkle) {
        ctx.clearRect(0, 0, W, H);
        drawNebula(now, px, py);
        ctx.fillStyle = '#fff';
        for (const layer of layers) drawLayer(layer, now, px, py, scrollY, fixedTwinkle);
        ctx.globalAlpha = 1;
    }

    function drawStatic() {
        drawScene(0, 0, 0, 0, 0.75);
    }

    function spawnShooter() {
        const dir = Math.random() < 0.5 ? 1 : -1;     // travels right or left
        const angle = rand(0.25, 0.7);                // radians below horizontal
        const speed = rand(5.5, 9);
        const fromTop = Math.random() < 0.4;
        shooters.push({
            x: fromTop ? rand(0.1 * W, 0.9 * W) : (dir === 1 ? -40 : W + 40),
            y: fromTop ? -20 : rand(0, H * 0.5),
            ux: Math.cos(angle) * dir,
            uy: Math.sin(angle),
            speed,
            len: rand(70, 140),
            alpha: 1,
            fade: rand(0.006, 0.012),                 // per 60fps frame
            width: rand(0.9, 1.3)
        });
    }

    function drawShooters(f) {
        for (let i = shooters.length - 1; i >= 0; i--) {
            const s = shooters[i];
            const tailX = s.x - s.ux * s.len;
            const tailY = s.y - s.uy * s.len;

            const grad = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
            grad.addColorStop(0, 'rgba(255,255,255,0)');
            grad.addColorStop(1, `rgba(255,255,255,${Math.max(s.alpha, 0)})`);

            ctx.strokeStyle = grad;
            ctx.lineWidth = s.width;
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(s.x, s.y);
            ctx.stroke();

            s.x += s.ux * s.speed * f;
            s.y += s.uy * s.speed * f;
            s.alpha -= s.fade * f;

            if (s.alpha <= 0 || s.x < -s.len - 60 || s.x > W + s.len + 60 || s.y > H + 60) {
                shooters.splice(i, 1);
            }
        }
    }

    function frame(now) {
        rafId = requestAnimationFrame(frame);

        const dt = now - last;
        const moving = Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.0005;
        if (!moving && !shooters.length && dt < IDLE_FRAME_MS) return;
        last = now;

        // Ease toward the pointer, framerate independent. Low rate = smooth, floaty feel.
        const k = 1 - Math.pow(0.001, Math.min(dt, 100) / 1000);
        pointer.x += (pointer.tx - pointer.x) * k * 0.9;
        pointer.y += (pointer.ty - pointer.y) * k * 0.9;

        if (now >= nextShooter) {
            if (shooters.length < 2) spawnShooter();
            if (Math.random() < 0.15 && shooters.length < 2) spawnShooter(); // occasional pair
            nextShooter = now + rand(3000, 9000);
        }

        drawScene(now, pointer.x, pointer.y, window.scrollY || 0);
        drawShooters(Math.min(dt, 100) / 16.667);
    }

    function start() {
        if (rafId || reduceMotion.matches || document.hidden) return;
        last = performance.now();
        nextShooter = last + rand(1500, 4000);
        rafId = requestAnimationFrame(frame);
    }

    function stop() {
        cancelAnimationFrame(rafId);
        rafId = 0;
    }

    window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        pointer.tx = (e.clientX / W - 0.5) * 2;
        pointer.ty = (e.clientY / H - 0.5) * 2;
    }, { passive: true });

    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resize, 150);
    });

    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

    reduceMotion.addEventListener('change', () => {
        if (reduceMotion.matches) {
            stop();
            shooters = [];
            drawStatic();
        } else {
            start();
        }
    });

    resize();
    if (reduceMotion.matches) drawStatic();
    else start();
})();
