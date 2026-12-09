"use strict";
Rift.makeScene = function (T) {
    const canvas = document.getElementById("world"), field = document.getElementById("arena");
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.setClearColor(0x253036);
    const scene = new T.Scene(), camera = new T.OrthographicCamera(-6.2, 6.2, 8, -8, .1, 95);
    const target = new T.Vector3(0, .15, 0);
    camera.position.set(0, 25.2, 20.4);
    camera.lookAt(target);
    scene.add(new T.HemisphereLight(0xe0f4ff, 0x727569, 1.85));
    const sun = new T.DirectionalLight(0xffedcc, 2.55);
    sun.position.set(-8, 14, 5);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 13, bottom: -13, near: .5, far: 42 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -.0007;
    sun.shadow.normalBias = .035;
    scene.add(sun);
    const rim = new T.DirectionalLight(0x70b7dc, 1.15);
    rim.position.set(5, 5, -6);
    scene.add(rim);
    const meshes = new Map(), materials = new Map(), temp = new T.Vector3(), tau = Math.PI * 2;
    function mat(c, glow = false) {
        let k = c + ":" + glow;
        if (!materials.has(k))
            materials.set(k, glow ? new T.MeshBasicMaterial({ color: c }) : new T.MeshStandardMaterial({ color: c, roughness: .75, metalness: .26, flatShading: true }));
        return materials.get(k);
    }
    function geo(key, make) {
        if (!meshes.has(key))
            meshes.set(key, make());
        return meshes.get(key);
    }
    function group(parent, x = 0, y = 0, z = 0) {
        let g = new T.Group();
        g.position.set(x, y, z);
        parent.add(g);
        return g;
    }
    function part(parent, geometry, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, glow = false) {
        let m = new T.Mesh(geometry, mat(color, glow));
        m.position.set(x, y, z);
        m.scale.set(sx, sy, sz);
        m.rotation.set(rx, ry, rz);
        m.castShadow = !glow;
        m.receiveShadow = !glow;
        parent.add(m);
        return m;
    }
    const cube = geo("cube", () => new T.BoxGeometry(1, 1, 1)), oct = geo("oct", () => new T.OctahedronGeometry(1)), cyl = geo("cyl", () => new T.CylinderGeometry(.5, .5, 1, 10)), tip = geo("tip", () => new T.ConeGeometry(.5, 1, 5));
    const plateGeo = geo("plate", () => {
        const ring = [[-.36, -.5], [.36, -.5], [.5, -.3], [.5, .3], [.34, .5], [-.34, .5], [-.5, .3], [-.5, -.3]];
        const layers = [[-.5, .7], [-.34, 1], [.23, 1], [.5, .72]], p = [];
        const v = (l, i) => [ring[i][0] * layers[l][1], layers[l][0], ring[i][1] * layers[l][1]];
        for (let l = 0; l < 3; l++)
            for (let i = 0; i < 8; i++) {
                let j = (i + 1) % 8;
                p.push(...v(l, i), ...v(l + 1, i), ...v(l, j), ...v(l, j), ...v(l + 1, i), ...v(l + 1, j));
            }
        for (let i = 1; i < 7; i++)
            p.push(...v(3, 0), ...v(3, i + 1), ...v(3, i), ...v(0, 0), ...v(0, i), ...v(0, i + 1));
        let g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
        g.computeVertexNormals();
        return g;
    });
    const plate = (p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, g = false) => part(p, plateGeo, c, x, y, z, w, h, d, rx, ry, rz, g);
    const box = (p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, g = false) => part(p, cube, c, x, y, z, w, h, d, rx, ry, rz, g);
    const shard = (p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, g = false) => part(p, oct, c, x, y, z, w, h, d, rx, ry, rz, g);
    const drum = (p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, g = false) => part(p, cyl, c, x, y, z, w, h, d, rx, ry, rz, g);
    const mergedMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .74, metalness: .24, flatShading: true }), lightMat = new T.MeshBasicMaterial({ vertexColors: true });
    // Merge rigid parts per joint. Moving limbs retain their own transforms and shadows.
    function bake(p) {
        for (const child of [...p.children])
            if (child.isGroup)
                bake(child);
        for (const glow of [false, true]) {
            let positions = [], normals = [], colors = [];
            for (const m of [...p.children]) {
                if (!m.isMesh || !!m.material.isMeshBasicMaterial !== glow || !m.material.color)
                    continue;
                m.updateMatrix();
                let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
                g.applyMatrix4(m.matrix);
                positions.push(...g.attributes.position.array);
                normals.push(...g.attributes.normal.array);
                const color = m.material.color;
                for (let i = 0; i < g.attributes.position.count; i++)
                    colors.push(color.r, color.g, color.b);
                p.remove(m);
                g.dispose();
            }
            if (positions.length) {
                let g = new T.BufferGeometry();
                for (const [name, values] of [["position", positions], ["normal", normals], ["color", colors]])
                    g.setAttribute(name, new T.Float32BufferAttribute(values, 3));
                let m = new T.Mesh(g, glow ? lightMat : mergedMat);
                m.castShadow = m.receiveShadow = !glow;
                m.userData.owned = true;
                p.add(m);
            }
        }
    }
    function demolish(g) {
        g.traverse(o => {
            if (o.userData.owned)
                o.geometry.dispose();
        });
        g.removeFromParent();
    }
    const floorTex = new T.CanvasTexture(Rift.floorArt());
    floorTex.colorSpace = T.SRGBColorSpace;
    floorTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const floor = new T.Mesh(new T.PlaneGeometry(13.6, 24.7), new T.MeshStandardMaterial({ map: floorTex, roughness: .96, metalness: .12 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const walls = group(scene);
    function wall(x, z, len, ang) {
        const p = group(walls, x, 0, z);
        p.rotation.y = ang;
        plate(p, "#283338", 0, .32, 0, .85, .74, len);
        box(p, "#414e50", 0, .61, 0, .63, .15, len * .96);
        box(p, "#18252a", -.28, .42, 0, .16, .22, len * .84);
        box(p, "#a3c9b6", -.37, .51, 0, .035, .055, len * .56, 0, 0, 0, true);
        box(p, "#1b292c", 0, .705, 0, .45, .045, len * .55);
        for (let j = -2; j <= 2; j++) {
            box(p, "#607073", 0, .75, j * len * .08, .41, .04, .055, 0, .13);
            box(p, "#c8ad61", -.23, .725, j * len * .08, .11, .036, .068, 0, .13);
        }
        for (let e of [-1, 1]) {
            plate(p, "#687273", 0, .63, e * len * .4, .87, .25, .18);
            box(p, "#c1ae62", -.21, .77, e * len * .4, .16, .03, .16);
        }
    }
    for (let side of [-1, 1]) {
        for (let j = -3; j <= 3; j++)
            wall(side * 5.98, j * 2.43, 2.36, side < 0 ? Math.PI : 0);
        for (let end of [-1, 1]) {
            wall(side * 5.06, end * 9.33, 2.75, side * end * -.67 + (side < 0 ? Math.PI : 0));
            wall(side * 2.1, end * 10.3, 4.0, Math.PI / 2);
        }
    }
    for (let side of [-1, 1])
        for (let end of [-1, 1]) {
            const post = group(walls, side * 5.3, 0, end * 7.3), lamp = end < 0 ? "#ffad66" : "#94d9d9";
            plate(post, "#253238", 0, .37, 0, .84, .85, 1.20);
            plate(post, "#657171", 0, .81, 0, .72, .19, 1.13);
            for (let k = -1; k <= 1; k++) {
                box(post, "#172329", 0, .965, k * .29, .56, .24, .19);
                box(post, lamp, 0, 1.10, k * .29, .43, .035, .115, 0, 0, 0, true);
            }
        }
    bake(walls);
    const soft = document.createElement("canvas");
    soft.width = 128;
    soft.height = 128;
    const sc = soft.getContext("2d"), grad = sc.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "#fff");
    grad.addColorStop(.19, "#ffffffe6");
    grad.addColorStop(.46, "#ffffff60");
    grad.addColorStop(.76, "#ffffff12");
    grad.addColorStop(1, "#ffffff00");
    sc.fillStyle = grad;
    sc.fillRect(0, 0, 128, 128);
    const softTex = new T.CanvasTexture(soft);
    function glowSprite(p, c, x, y, z, size) {
        const s = new T.Sprite(new T.SpriteMaterial({ map: softTex, color: c, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: .70 }));
        s.position.set(x, y, z);
        s.scale.setScalar(size);
        p.add(s);
        return s;
    }
    function contact(p, size, depth) {
        const m = new T.Mesh(new T.PlaneGeometry(size, depth), new T.MeshBasicMaterial({ map: softTex, color: 0x051017, transparent: true, opacity: .65, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.y = .022;
        m.userData.owned = true;
        p.add(m);
        return m;
    }
    function ring(p, r, width, c, opacity = .85, start = 0, arc = tau) {
        let m = new T.Mesh(new T.RingGeometry(Math.max(.001, r - width), r, 64, 1, start, arc), new T.MeshBasicMaterial({ color: c, transparent: true, opacity, side: T.DoubleSide, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.y = .042;
        p.add(m);
        m.userData.owned = true;
        return m;
    }
    function makeBoss(id) {
        let root = new T.Group(), body = group(root), arms = [], legs = [];
        let hot = ["#ff862a", "#74dbff", "#a8ee9d"][id], core = ["#ffe78a", "#e8ffff", "#edffd0"][id], mid = ["#735547", "#738c9b", "#637674"][id], armor = ["#495056", "#546b80", "#485e5d"][id], dark = "#2e353b", edge = ["#a18a6c", "#a7c6d5", "#9aa994"][id];
        // A low head between the pauldrons, a forward reactor and massive articulated fists.
        plate(body, dark, 0, 1.24, 0, 1.65, .88, 1.03);
        plate(body, mid, 0, 1.63, -.02, 1.72, .45, 1.14);
        for (let s of [-1, 1]) {
            let leg = group(body, s * .72, 0, .05);
            legs.push(leg);
            drum(leg, dark, 0, .85, 0, .63, .87, .7);
            plate(leg, armor, 0, .51, .03, .83, .86, .95, -.08, 0, -s * .09);
            plate(leg, mid, s * .12, .6, .35, .67, .55, .59);
            plate(leg, dark, 0, .21, .23, 1.02, .40, 1.40);
            plate(leg, edge, 0, .29, .47, .82, .24, .76);
            for (let k of [-1, 1])
                box(leg, hot, k * .22, .42, .62, .10, .035, .47, 0, 0, 0, true);
        }
        plate(body, dark, 0, 2.22, -.09, 2.55, 1.45, 1.48);
        plate(body, armor, 0, 2.55, -.13, 2.48, .92, 1.6);
        for (let s of [-1, 1]) {
            plate(body, mid, s * .72, 2.51, .4, 1.04, .55, .86, .10, s * .1, s * .23);
            plate(body, edge, s * .81, 2.72, .35, .92, .15, .69, .08, -s * .12, s * .17);
            for (let j = 0; j < 3; j++)
                box(body, hot, s * (.53 + j * .17), 2.47 + j * .045, .786, .085, .07, .085, 0, 0, .19 * s, true);
            plate(body, armor, s * .55, 1.9, .51, .9, .4, .55, 0, s * .12, s * .27);
        }
        drum(body, dark, 0, 2.17, .73, .99, .30, .99, Math.PI / 2);
        drum(body, edge, 0, 2.17, .89, .80, .1, .80, Math.PI / 2);
        drum(body, hot, 0, 2.17, .965, .66, .105, .66, Math.PI / 2, 0, 0, true);
        shard(body, core, 0, 2.17, 1.04, .19, .25, .09, 0, 0, .1, true);
        plate(body, dark, 0, 2.9, -.04, .91, .66, .85);
        plate(body, mid, 0, 3.1, -.025, 1.08, .40, .96);
        plate(body, armor, 0, 3.2, -.08, .77, .30, .75);
        plate(body, "#202930", 0, 2.968, .42, .82, .27, .18);
        box(body, hot, 0, 3.005, .527, .64, .088, .065, 0, 0, 0, true);
        plate(body, edge, 0, 2.85, .42, .39, .22, .24);
        for (let s of [-1, 1]) {
            let arm = group(body, s * 1.33, 2.55, -.01);
            arms.push(arm);
            drum(arm, dark, 0, -.09, 0, .92, .93, .88, 0, 0, Math.PI / 2);
            plate(arm, dark, s * .28, .02, 0, 1.31, .86, 1.46, 0, 0, s * .1);
            plate(arm, mid, s * .28, .21, -.03, 1.35, .67, 1.48, -.12, s * .10, -s * .12);
            plate(arm, edge, s * .25, .48, -.02, .94, .18, 1.13, -.13, 0, -s * .13);
            plate(arm, armor, s * .34, .56, -.10, .72, .23, .90, -.12, 0, -s * .15);
            for (let j = 0; j < 3; j++)
                box(arm, hot, s * (.01 + j * .22), .405, .41, .10, .065, .42, -.33, 0, -s * .12, true);
            drum(arm, dark, s * .46, -.52, .06, .73, .80, .73);
            drum(arm, hot, s * .45, -.63, .07, .75, .13, .77, 0, 0, 0, true);
            plate(arm, armor, s * .48, -1, .19, 1.07, 1.13, 1.13, -.16, 0, s * .06);
            plate(arm, mid, s * .53, -.92, .56, .90, .73, .72, -.14, s * .1, s * .08);
            for (let j = 0; j < 3; j++)
                plate(arm, dark, s * (.20 + j * .242), -1.47, .40, .23, .36, .66, -.22);
            for (let j = 0; j < 2; j++) {
                box(arm, hot, s * (.32 + j * .32), -.98, .91, .11, .4, .05, -.12, 0, 0, true);
            }
            if (id === 0) {
                for (let k = 0; k < 2; k++) {
                    drum(body, dark, s * (.72 + k * .3), 3.03, -.55, .38, .99 - k * .2, .38, -.22, 0, -s * .12);
                    drum(body, hot, s * (.72 + k * .3), 3.52 - k * .1, -.65, .26, .044, .26, -.22, 0, -s * .12, true);
                }
                part(arm, tip, mid, s * .8, .47, -.18, .43, .8, .55, 0, 0, -s * .55);
            }
            else if (id === 1) {
                for (let k = 0; k < 4; k++) {
                    shard(arm, k % 2 ? "#89c7e0" : "#6196b3", s * (.12 + k * .22), .73 + k * .11, -.42 + k * .19, .22, .68 + k * .1, .25, -.2, 0, -s * (.1 + k * .19));
                }
                shard(body, "#9cd9ed", s * .37, 3.43, -.2, .15, .53, .20, -.27, 0, -s * .3);
            }
            else {
                for (let k = 0; k < 3; k++) {
                    shard(arm, k % 2 ? edge : armor, s * (.62 + k * .18), .5 + k * .13, -.59 + k * .12, .27, .98, .48, -.65, 0, -s * .68);
                    shard(arm, hot, s * (.62 + k * .18), .65 + k * .13, -.57 + k * .12, .06, .76, .1, -.65, 0, -s * .68, true);
                }
                shard(arm, edge, s * .66, -1.68, .24, .28, 1.05, .33, -.3, 0, s * .2);
            }
        }
        if (id === 1) {
            body.scale.set(1.05, 1.12, 1.08);
            for (const side of [-1, 1]) {
                shard(body, "#86bed6", side * .48, 3.38, -.60, .32, 1.09, .36, -.47, 0, -side * .33);
                shard(body, "#c3e9f4", side * .85, 2.10, .75, .26, .55, .22, .18, 0, side * .48);
            }
            shard(body, "#b1efff", 0, 2.22, 1.04, .27, .43, .22, 0, 0, 0, true);
        } else if (id === 2) {
            body.scale.set(.88, 1.09, .89);
            for (const side of [-1, 1]) {
                const wing = group(body, side * 1.05, 2.85, -.48);
                shard(wing, "#728a84", side * .82, .26, -.52, .32, 1.39, .60, -.36, 0, -side * .88);
                shard(wing, "#b5efb2", side * 1.03, .43, -.60, .08, 1.12, .28, -.36, 0, -side * .88, true);
                drum(wing, dark, 0, .02, -.36, .82, .56, .82, .81);
                drum(wing, hot, 0, .24, -.14, .57, .056, .57, .81, 0, 0, true);
            }
        }
        bake(body);
        return { root, body, arms, legs, hot };
    }
    function makePilot() {
        let root = group(scene), body = group(root);
        const white = "#c6d9df", armor = "#638394", dark = "#273f4b", blue = "#64e3ff", gold = "#c9e88a";
        plate(body, dark, 0, .66, 0, .5, .55, .36);
        plate(body, white, 0, .85, .02, .63, .40, .44);
        plate(body, armor, 0, .94, -.03, .50, .23, .40);
        box(body, blue, 0, .84, .254, .18, .11, .035, 0, 0, 0, true);
        plate(body, dark, 0, 1.18, 0, .41, .40, .39);
        plate(body, white, 0, 1.31, -.01, .47, .23, .45);
        box(body, blue, 0, 1.19, .216, .34, .077, .034, 0, 0, 0, true);
        for (const s of [-1, 1]) {
            plate(body, armor, s * .21, .30, -s * .065, .24, .5, .30, 0, 0, s * .12);
            plate(body, white, s * .22, .13, .055 - s * .065, .31, .22, .52);
            plate(body, white, s * .36, .91, 0, .34, .34, .44, 0, 0, -s * .2);
            plate(body, armor, s * .40, .67, .1, .23, .43, .27, -.32);
            shard(body, blue, s * .28, 1.02, -.28, .10, .52, .13, -.62, 0, s * .1);
            shard(body, armor, s * .28, .54, -.27, .22, .36, .18, -.5, 0, -s * .3);
        }
        box(body, dark, .46, .66, .49, .24, .23, .96);
        box(body, white, .46, .78, .54, .24, .09, .86);
        box(body, blue, .46, .67, .99, .17, .13, .09, 0, 0, 0, true);
        shard(body, gold, -.48, .63, .57, .095, .13, .65, -.18, 0, 0, true);
        bake(body);
        return { root, body };
    }
    let boss = null, bossRing = null, bossGlow = null, id = 0;
    const pilot = makePilot();
    contact(pilot.root, 1.5, 1.3);
    ring(pilot.root, .75, .027, "#a5ffad", .7);
    const pilotHalo = glowSprite(pilot.root, "#71cfff", 0, .67, .17, .85);
    const idleLight = new T.PointLight(0xff6d22, 6, 5, 2);
    scene.add(idleLight);
    const plLight = new T.PointLight(0x58d1fc, 2.5, 3.5);
    scene.add(plLight);
    function selectBoss(index) {
        if (boss) {
            boss.root.traverse(o => {
                if (o.material && o.material !== mergedMat && o.material !== lightMat)
                    o.material.dispose();
            });
            demolish(boss.root);
        }
        id = index;
        boss = makeBoss(id);
        scene.add(boss.root);
        contact(boss.root, 5.0, 3.15);
        bossRing = group(boss.root);
        for (let i = 0; i < 4; i++)
            ring(bossRing, 2.38, .04, boss.hot, .62, i * tau / 4 + .14, 1.22);
        bossGlow = glowSprite(boss.body, boss.hot, 0, 2.18, 1.07, 1.6);
        idleLight.color.set(boss.hot);
    }
    function blueprint(index) {
        const el = document.getElementById("blueprint"), c = el.getContext("2d");
        c.clearRect(0, 0, el.width, el.height);
        let model = makeBoss(index), ink = Rift.bosses[index].color;
        const cam = new T.OrthographicCamera(-3.65, 3.65, 2.32, -2.32, .1, 70);
        cam.position.set(5.2, 4.3, 10);
        cam.lookAt(0, 1.7, 0);
        cam.updateMatrixWorld();
        model.root.updateMatrixWorld(true);
        const faces = [], v = new T.Vector3(), pts = [];
        model.root.traverse(m => {
            if (!m.isMesh)
                return;
            let a = m.geometry.attributes.position;
            for (let i = 0; i < a.count; i += 3) {
                pts.length = 0;
                for (let j = 0; j < 3; j++) {
                    v.fromBufferAttribute(a, i + j).applyMatrix4(m.matrixWorld).project(cam);
                    pts.push([(v.x * .5 + .5) * 540, (-v.y * .5 + .5) * 285, v.z]);
                }
                const [A, B, C] = pts, area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
                if (area < -.6)
                    faces.push({ p: pts.slice(), z: (A[2] + B[2] + C[2]) / 3, glow: m.material === lightMat });
            }
        });
        c.lineWidth = 1;
        c.strokeStyle = ink + "55";
        c.setLineDash([5, 6]);
        c.beginPath();
        c.ellipse(270, 244, 163, 23, 0, 0, tau);
        c.moveTo(73, 140);
        c.lineTo(468, 140);
        c.moveTo(270, 15);
        c.lineTo(270, 265);
        c.stroke();
        c.setLineDash([]);
        faces.sort((a, b) => b.z - a.z);
        for (const f of faces) {
            let [a, b, d] = f.p;
            c.beginPath();
            c.moveTo(...a.slice(0, 2));
            c.lineTo(...b.slice(0, 2));
            c.lineTo(...d.slice(0, 2));
            c.closePath();
            c.fillStyle = f.glow ? ink : "#292d2b";
            c.fill();
            c.lineWidth = .82;
            c.strokeStyle = f.glow ? ink : ink + "a8";
            c.stroke();
        }
        c.strokeStyle = ink + "88";
        c.lineWidth = 1.4;
        for (let x of [85, 454])
            for (let y of [35, 244]) {
                let sx = x < 270 ? 1 : -1, sy = y < 150 ? 1 : -1;
                c.beginPath();
                c.moveTo(x + 12 * sx, y);
                c.lineTo(x, y);
                c.lineTo(x, y + 12 * sy);
                c.stroke();
            }
        demolish(model.root);
    }
    const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), ndc = new T.Vector2();
    function resize() {
        let w = field.clientWidth, h = field.clientHeight;
        if (!w || !h)
            return;
        renderer.setSize(w, h, false);
        camera.left = -6.2;
        camera.right = 6.2;
        camera.top = 6.2 * h / w;
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
    }
    new ResizeObserver(resize).observe(field);
    resize();
    function ground(cx, cy) {
        let b = field.getBoundingClientRect();
        ndc.set((cx - b.left) / b.width * 2 - 1, -(cy - b.top) / b.height * 2 + 1);
        ray.setFromCamera(ndc, camera);
        ray.ray.intersectPlane(plane, temp);
        return { x: Rift.clamp(temp.x, -5.45, 5.45), z: Rift.clamp(temp.z, -9.5, 9.5) };
    }
    function project(x, y, z) {
        temp.set(x, y, z).project(camera);
        return { x: (temp.x * .5 + .5) * field.clientWidth, y: (.5 - temp.y * .5) * field.clientHeight };
    }
    const fx = [], projectiles = new Map(), pools = new Map();
    function projectile(p) {
        let groupKey = p.look, m = pools.get(groupKey)?.pop();
        if (!m) {
            m = new T.Group();
            let c = p.color;
            if (["fireball", "homing", "wind"].includes(p.look)) {
                shard(m, c, 0, 0, 0, .195, .21, .23, 0, 0, 0, true);
                shard(m, "#fff3bb", 0, 0, .04, .125, .139, .14, 0, 0, 0, true);
                glowSprite(m, c, 0, 0, 0, .89);
            }
            else {
                shard(m, c, 0, 0, 0, .095, .095, .40, 0, 0, 0, true);
                shard(m, "#e7fdff", 0, .025, .085, .05, .05, .28, 0, 0, 0, true);
                shard(m, c, 0, 0, -.35, .041, .036, .21, 0, 0, 0, true);
                glowSprite(m, c, 0, 0, 0, .48);
            }
        }
        m.scale.setScalar(p.size || 1);
        scene.add(m);
        projectiles.set(p, m);
        return m;
    }
    function syncProjectiles(list) {
        const live = new Set(list);
        for (const [p, m] of projectiles)
            if (!live.has(p)) {
                m.removeFromParent();
                if (!pools.has(p.look))
                    pools.set(p.look, []);
                pools.get(p.look).push(m);
                projectiles.delete(p);
            }
        for (const p of list) {
            const m = projectiles.get(p) || projectile(p);
            m.position.set(p.x, p.y, p.z);
            m.rotation.y = Math.atan2(p.vx, p.vz);
        }
    }
    const particleGeo = new T.OctahedronGeometry(1), particleMat = new T.MeshBasicMaterial({ vertexColors: false });
    let batch = new T.InstancedMesh(particleGeo, particleMat, 650);
    batch.count = 0;
    batch.frustumCulled = false;
    scene.add(batch);
    const particles = [], dummy = new T.Object3D(), color = new T.Color();
    function sparks(x, y, z, c, n = 12, power = 1) {
        for (let i = 0; i < n && particles.length < 650; i++) {
            let a = Math.random() * tau, sp = (1 + Math.random() * 4) * power, life = .18 + Math.random() * .43;
            particles.push({ x, y, z, vx: Math.cos(a) * sp, vy: (1 + Math.random() * 6) * power, vz: Math.sin(a) * sp, life, total: life, c: i % 4 ? c : "#fff7da", s: (.025 + Math.random() * .061) * Math.sqrt(power), a });
        }
    }
    function shock(x, z, c, r = 2, duration = .42) {
        let g = group(scene, x, .045, z);
        ring(g, 1, .032, c, .9);
        ring(g, .91, .012, c, .55);
        fx.push({ g, life: duration, total: duration, r });
    }
    function beam(x, z, X, Z, c, width = .18) {
        let g = group(scene, (x + X) / 2, .72, (z + Z) / 2);
        g.rotation.y = Math.atan2(X - x, Z - z);
        let len = Math.hypot(X - x, Z - z);
        box(g, c, 0, 0, 0, width, width, len, 0, 0, 0, true);
        box(g, "#f5ffff", 0, .02, 0, width * .37, width * .5, len, 0, 0, 0, true);
        fx.push({ g, life: .19, total: .19, beam: true });
    }
    function eruption(id, x, z, angle = 0, end = false) {
        const g = group(scene, x, .04, z), tone = Rift.skills[id].tint;
        g.rotation.y = angle;
        const duration = id === 1 ? .34 : id === 2 ? .44 : end ? .66 : .38;
        if (id === 0 || id === 2) {
            const count = id === 2 ? 10 : 6;
            for (let i = 0; i < count; i++) {
                const a = i * tau / count, r = (id === 0 ? .73 : 1.13) * (.6 + Math.random() * .5), h = (id === 0 ? .65 : 1.35) * (.55 + Math.random());
                const q = group(g, Math.sin(a) * r, .13, Math.cos(a) * r);
                q.rotation.y = a;
                shard(q, i % 3 === 0 && id === 2 ? "#ffa65f" : "#43bcee", 0, h * .58, 0, .19, h * .71, .21, .38, 0, .12, true);
                shard(q, "#d7fcff", 0, h * .68, .07, .073, h * .59, .098, .38, 0, .12, true);
            }
        }
        else if (id === 1) {
            // Three curved ribbons grow across the precise cone used by the hit test.
            for (let k = 0; k < 3; k++) {
                const positions = [];
                for (let j = 0; j < 26; j++) {
                    const a = (j / 26 - .5) * 1.32, b = ((j + 1) / 26 - .5) * 1.32, r = 3.6 + k * 2.4;
                    const v = (a, inner) => [Math.sin(a) * (r - inner * .76), .26 + inner * .64 + Math.cos(a * 3) * .2, Math.cos(a) * (r - inner * .76)];
                    positions.push(...v(a, 0), ...v(b, 0), ...v(a, 1), ...v(b, 0), ...v(b, 1), ...v(a, 1));
                }
                let geom = new T.BufferGeometry();
                geom.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
                let m = new T.Mesh(geom, new T.MeshBasicMaterial({ color: k === 1 ? "#ffe386" : "#ff6f30", side: T.DoubleSide, transparent: true, opacity: .7, depthWrite: false, blending: T.AdditiveBlending }));
                m.userData.owned = true;
                g.add(m);
            }
        }
        else {
            const color = id === 4 ? "#91ffc8" : end ? "#eee0ff" : "#b7caff";
            let flare = glowSprite(g, color, 0, 1.3, 0, end ? 5.7 : 2.6);
            flare.material.opacity = .93;
            for (let k = 0; k < (end ? 12 : 6); k++) {
                const a = k * tau / (end ? 12 : 6), r = end ? 1.83 : 1.15, q = group(g, Math.sin(a) * r, .6, Math.cos(a) * r);
                q.rotation.y = a;
                shard(q, k % 2 ? tone : id === 3 ? "#ff995c" : "#7af4d8", 0, .36, 0, .16, end ? 1.36 : .75, .19, .49, 0, 0, true);
            }
            if (end) {
                let l = glowSprite(g, "#dfbcff", 0, 1.95, 0, 3.3);
                l.scale.set(2.6, 7.5, 1);
                shard(g, "#ffefd4", 0, 1.5, 0, .21, 3.4, .22, 0, 0, 0, true);
            }
        }
        fx.push({ g, life: duration, total: duration, eruption: id + 1 });
    }
    const aimLayer = group(scene), warnLayer = group(scene);
    let aimKey = "", warnKey = "";
    function erase(p) {
        for (let child of [...p.children]) {
            child.traverse(o => {
                if (o.isMesh || o.isLine) {
                    o.geometry.dispose();
                    o.material.dispose();
                }
            });
            p.remove(child);
        }
    }
    function disc(p, r, c, alpha) {
        let m = new T.Mesh(new T.CircleGeometry(r, 60), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: alpha, side: T.DoubleSide, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.y = .038;
        p.add(m);
        return m;
    }
    function flatPolygon(p, points, c, alpha) {
        let s = new T.Shape();
        points.forEach(([x, z], i) => i ? s.lineTo(x, -z) : s.moveTo(x, -z));
        s.closePath();
        let m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: alpha, side: T.DoubleSide, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.y = .055;
        p.add(m);
        const l = new T.LineLoop(new T.BufferGeometry().setFromPoints(points.map(([x, z]) => new T.Vector3(x, .064, z))), new T.LineBasicMaterial({ color: c }));
        p.add(l);
    }
    function indicator(p, shape, r, c, warning = false) {
        if (shape === "circle") {
            disc(p, r, c, .12);
            ring(p, r, .045, c, .9);
            ring(p, r * .8, .018, c, .58);
            for (let i = 0; i < 4; i++) {
                const a = i * tau / 4;
                const pts = [[r * .74, 0], [r * .98, -.085], [r * .98, .085]].map(([u, v]) => [Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v]);
                flatPolygon(p, pts, c, .86);
            }
            ring(p, .13, .035, c, 1);
        }
        else if (shape === "fan") {
            let pts = [[0, 0]];
            for (let i = 0; i <= 40; i++) {
                let a = (i / 40 - .5) * 1.32;
                pts.push([Math.sin(a) * r, Math.cos(a) * r]);
            }
            flatPolygon(p, pts, c, .15);
        }
        else {
            let w = warning ? .72 : .56;
            flatPolygon(p, [[-w, 0], [w, 0], [w, r], [-w, r]], c, .18);
        }
    }
    function indicators(s) {
        const a = s.aim, skill = a && Rift.skills[a.id];
        let key = skill ? String(a.id) : "";
        if (key !== aimKey) {
            erase(aimLayer);
            aimKey = key;
            if (a)
                indicator(aimLayer, skill.shape, skill.range, skill.tint);
        }
        if (a) {
            let circle = skill.shape === "circle";
            aimLayer.position.set(circle ? a.x : s.p.x, .035, circle ? a.z : s.p.z);
            aimLayer.rotation.y = circle ? 0 : Math.atan2(a.x - s.p.x, a.z - s.p.z);
        }
        let w = s.warning, wkey = w ? String(w.serial) : "";
        if (wkey !== warnKey) {
            erase(warnLayer);
            warnKey = wkey;
            if (w)
                indicator(warnLayer, w.shape, w.radius, "#ff6846", true);
        }
        if (w) {
            warnLayer.position.set(w.x, .018, w.z);
            warnLayer.rotation.y = w.angle || 0;
            warnLayer.children.forEach(m => {
                if (m.isMesh)
                    m.material.opacity = (m.geometry.type === "CircleGeometry" ? .16 : .55) + .2 * Math.sin(s.time * 19);
            });
        }
    }
    let elapsed = 0;
    function render(s, dt) {
        elapsed += dt;
        const p = s.p, b = s.b;
        if (!boss || s.bossId !== id)
            selectBoss(s.bossId);
        let defeat = s.next > 0 ? 1 - s.next / 1.3 : 0;
        boss.root.position.set(b.x, -defeat * 1.6, b.z);
        boss.root.rotation.y = b.facing;
        boss.root.scale.setScalar(1.10 * (1 - defeat * .56));
        const down = b.broken > 0, bob = Math.sin(elapsed * 2.3);
        boss.body.position.y = (down ? -.48 : bob * .038) + b.recoil * .075;
        boss.body.rotation.x = down ? .23 : -b.recoil * .037;
        for (let i = 0; i < 2; i++) {
            boss.arms[i].rotation.x = (down ? .22 : Math.sin(elapsed * 2.1 + i * 2.1) * .09) - (s.warning ? Math.min(1, s.warning.age * 2) * .52 : 0);
            boss.arms[i].rotation.z = (i ? 1 : -1) * (down ? .20 : .04 + Math.sin(elapsed * 1.4) * .03);
        }
        bossGlow.material.opacity = .58 + .16 * Math.sin(elapsed * 4) + b.recoil * .15;
        bossRing.rotation.y = elapsed * .22;
        idleLight.position.set(b.x, 1.8, b.z + 1.25);
        pilot.root.position.set(p.x, 0, p.z);
        pilot.body.rotation.y = p.facing;
        pilot.body.position.y = p.rolling > 0 ? .20 : Math.abs(Math.sin(elapsed * (p.moving ? 12 : 2.4))) * (p.moving ? .078 : .016);
        pilot.body.rotation.x = p.rolling > 0 ? (1 - p.rolling / .27) * tau : 0;
        pilot.body.rotation.z = p.moving ? Math.sin(elapsed * 12) * .055 : 0;
        pilot.body.visible = !(p.hurt > .1 && Math.floor(p.hurt * 17) % 2);
        pilotHalo.material.opacity = p.enchant > 0 ? .9 : .4;
        plLight.position.set(p.x, 1, p.z);
        syncProjectiles(s.bullets);
        indicators(s);
        for (let i = particles.length - 1; i >= 0; i--) {
            let q = particles[i];
            q.life -= dt;
            if (q.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            q.x += q.vx * dt;
            q.y = Math.max(.04, q.y + q.vy * dt);
            q.z += q.vz * dt;
            q.vy -= 12 * dt;
        }
        particles.forEach((q, i) => {
            let size = q.s * Math.min(1, q.life * 7);
            dummy.position.set(q.x, q.y, q.z);
            dummy.rotation.set(.5, q.a, q.a + q.life * 3);
            dummy.scale.set(size, size * (1.8 + q.life), size);
            dummy.updateMatrix();
            batch.setMatrixAt(i, dummy.matrix);
            batch.setColorAt(i, color.set(q.c));
        });
        batch.count = particles.length;
        batch.instanceMatrix.needsUpdate = true;
        if (batch.instanceColor)
            batch.instanceColor.needsUpdate = true;
        for (let i = fx.length - 1; i >= 0; i--) {
            let f = fx[i];
            f.life -= dt;
            let t = 1 - Math.max(0, f.life) / f.total;
            if (f.beam) {
                f.g.scale.x = f.g.scale.y = 1 - t;
            }
            else if (f.eruption) {
                let spread = .32 + .85 * Math.sin(t * Math.PI / 2), rise = Math.sin(Math.PI * t) ** .5;
                f.g.scale.set(spread, Math.max(.001, rise), spread);
                if (f.eruption >= 4)
                    f.g.rotation.y += dt * 3;
            }
            else {
                f.g.scale.setScalar(.16 + f.r * (1 - (1 - t) ** 2));
                f.g.children.forEach((m, j) => m.material.opacity = (1 - t) * (j ? .4 : .95));
            }
            if (f.life <= 0) {
                if (f.eruption) {
                    f.g.traverse(o => {
                        if (o.isSprite)
                            o.material.dispose();
                        if (o.userData.owned) {
                            o.geometry.dispose();
                            o.material.dispose();
                        }
                    });
                }
                else if (!f.beam)
                    erase(f.g);
                f.g.removeFromParent();
                fx.splice(i, 1);
            }
        }
        const kick = s.shake;
        camera.position.set(kick * (Math.random() - .5), 25.2 + kick * (Math.random() - .5), 20.4);
        camera.updateMatrixWorld();
        renderer.render(scene, camera);
    }
    return { render, ground, project, blueprint, sparks, shock, beam, eruption, resize, renderer };
};
