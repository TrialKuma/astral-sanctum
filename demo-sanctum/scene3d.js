"use strict";
(() => {
  const THREE = window.THREE || window.RiftFileThree;
  const BOUNDS = { x: 5.5, z: 8.6 };
  window.ARENA_BOUNDS = BOUNDS;

  class Scene25D {
    constructor(container) {
      this.container = container;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x1b1721);
      this.scene.fog = new THREE.Fog(0x1b1721, 28, 56);

      // 换用高锐度 2.5D 正交微缩沙盘相机（OrthographicCamera）：无边缘畸变，模型细节与石栏雕花饱满撑满画幅！
      this.frustumHalfW = 6.35;
      this.camera = new THREE.OrthographicCamera(-6.35, 6.35, 9, -9, 0.1, 95);
      this.baseCamPos = new THREE.Vector3(0, 24.5, 19.8);
      this.baseLookAt = new THREE.Vector3(0, 0.25, 0.35);
      this.camera.position.copy(this.baseCamPos);
      this.camera.lookAt(this.baseLookAt);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.22;
      container.appendChild(this.renderer.domElement);

      this.raycaster = new THREE.Raycaster();
      this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

      this.softGlowTex = new THREE.CanvasTexture(window.AstralArt.createSoftGlowCanvas());
      this.runeCircleTex = new THREE.CanvasTexture(window.AstralArt.createRunicCircleCanvas());

      this.shakeAmp = 0;
      this.zoomKick = 0;
      this.vfxList = [];
      this.afterimages = [];

      this._initLights();
      this._initSanctumArchitecture();
      this._initHeroSculpture();
      this._initAimReticles();

      this.bossGroup = new THREE.Group();
      this.scene.add(this.bossGroup);
      this.bulletGroup = new THREE.Group();
      this.scene.add(this.bulletGroup);
      this.vfxGroup = new THREE.Group();
      this.scene.add(this.vfxGroup);

      this.resize();
    }

    resize() {
      const w = this.container.clientWidth || 400;
      const h = this.container.clientHeight || 560;
      const aspect = w / h;
      const hw = this.frustumHalfW;
      const hh = hw / aspect;
      this.camera.left = -hw;
      this.camera.right = hw;
      this.camera.top = hh;
      this.camera.bottom = -hh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    }

    _makeGlowSprite(colorHex, scale, opacity = 0.72) {
      const mat = new THREE.SpriteMaterial({
        map: this.softGlowTex,
        color: colorHex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.scale.setScalar(scale);
      return sp;
    }

    _makeContactShadow(rx, rz) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(rx, rz),
        new THREE.MeshBasicMaterial({
          map: this.softGlowTex,
          color: 0x07050a,
          transparent: true,
          opacity: 0.68,
          depthWrite: false
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.025;
      return m;
    }

    _initLights() {
      // 通透三点电影布光：暖金天光 + 琥珀主投影光 + 冰蓝轮廓背光
      const hemi = new THREE.HemisphereLight(0xfff2dc, 0x564c68, 1.75);
      this.scene.add(hemi);

      const sun = new THREE.DirectionalLight(0xffeed4, 2.35);
      sun.position.set(8.5, 19.5, 10.5);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -13, near: 2, far: 45 });
      sun.shadow.bias = -0.0008;
      this.scene.add(sun);

      const rim = new THREE.DirectionalLight(0x74cbff, 1.15);
      rim.position.set(-8, 9, -9);
      this.scene.add(rim);
    }

    _initSanctumArchitecture() {
      const floorTex = new THREE.CanvasTexture(window.AstralArt.createSanctumFloorCanvas());
      floorTex.colorSpace = THREE.SRGBColorSpace;
      floorTex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

      // 主圣殿基座厚石台
      const platform = new THREE.Mesh(
        new THREE.BoxGeometry(13.2, 2.2, 20.0),
        new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.86, metalness: 0.14 })
      );
      platform.position.y = -1.1;
      platform.receiveShadow = true;
      this.scene.add(platform);

      // 四周镶金石雕护栏与神殿立柱
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x423937, roughness: 0.72, metalness: 0.22, flatShading: true });
      const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x292224, roughness: 0.78, metalness: 0.25, flatShading: true });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd99b38, roughness: 0.36, metalness: 0.72, flatShading: true });

      // 左右两侧低矮雕花护墙（不遮挡视野，界定矩形场地边界）
      [-1, 1].forEach(side => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 19.2), stoneMat);
        curb.position.set(side * 6.28, 0.29, 0);
        curb.castShadow = true;
        curb.receiveShadow = true;
        this.scene.add(curb);

        const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 18.8), goldMat);
        goldTrim.position.set(side * 6.08, 0.60, 0);
        this.scene.add(goldTrim);
      });

      // 上下两端圣殿门廊护栏
      [-1, 1].forEach(end => {
        [-3.8, 3.8].forEach(ox => {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.62, 0.68), stoneMat);
          seg.position.set(ox, 0.31, end * 9.65);
          seg.castShadow = true;
          seg.receiveShadow = true;
          this.scene.add(seg);

          const trim = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.22), goldMat);
          trim.position.set(ox, 0.64, end * 9.48);
          this.scene.add(trim);
        });
      });

      // 6 座神殿雕花短柱与 4 盏燃烧圣火盆
      this.brazierFlames = [];
      [-1, 1].forEach(side => {
        [-7.2, 0, 7.2].forEach((zPos, idx) => {
          const colGroup = new THREE.Group();
          colGroup.position.set(side * 6.28, 0, zPos);

          const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.85, 1.08), darkStoneMat);
          plinth.position.y = 0.42;
          plinth.castShadow = true;
          colGroup.add(plinth);

          const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 1.35, 8), stoneMat);
          shaft.position.y = 1.45;
          shaft.castShadow = true;
          colGroup.add(shaft);

          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.40, 0.24, 8), goldMat);
          cap.position.y = 2.18;
          colGroup.add(cap);

          if (idx !== 1) {
            // 四角青铜圣火盆
            const flameOuter = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.32, 0),
              new THREE.MeshBasicMaterial({ color: 0xff8524 })
            );
            flameOuter.position.y = 2.62;
            flameOuter.scale.set(0.85, 1.45, 0.85);
            colGroup.add(flameOuter);

            const glow = this._makeGlowSprite(0xff9b3d, 2.8, 0.62);
            glow.position.y = 2.68;
            colGroup.add(glow);
            this.brazierFlames.push({ mesh: flameOuter, glow, seed: side * 2 + idx });
          } else {
            // 中轴悬浮占星仪金环
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 24), goldMat);
            ring.position.y = 2.75;
            colGroup.add(ring);
            this.brazierFlames.push({ ring, seed: side * 5 });
          }

          this.scene.add(colGroup);
        });
      });
    }

    _initHeroSculpture() {
      this.heroRoot = new THREE.Group();
      this.heroRoot.add(this._makeContactShadow(1.5, 1.5));

      // 脚下精致双层方位罗盘环
      this.heroCompass = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 1.75),
        new THREE.MeshBasicMaterial({
          map: this.runeCircleTex,
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.55,
          depthWrite: false
        })
      );
      this.heroCompass.rotation.x = -Math.PI / 2;
      this.heroCompass.position.y = 0.032;
      this.heroRoot.add(this.heroCompass);

      this.heroBody = new THREE.Group();
      const robeMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.52, metalness: 0.22, flatShading: true });
      const crimsonMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55, metalness: 0.18, flatShading: true });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.72, flatShading: true });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.55 });
      const bootMat = new THREE.MeshStandardMaterial({ color: 0x29201e, roughness: 0.7 });

      // 双腿战靴（迈步交替动画）
      this.heroLegs = [];
      [-0.2, 0.2].forEach(lx => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.28), bootMat);
        leg.position.set(lx, 0.22, 0);
        leg.castShadow = true;
        this.heroBody.add(leg);
        this.heroLegs.push(leg);
      });

      // 大魔导长袍下摆与绯红内衬
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.58, 0.86, 10), robeMat);
      skirt.position.y = 0.68;
      skirt.castShadow = true;
      this.heroBody.add(skirt);

      const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.82, 0.62), crimsonMat);
      tabard.position.set(0, 0.69, 0.04);
      this.heroBody.add(tabard);

      // 胸甲与双肩鎏金魔导护肩
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.46, 10), robeMat);
      chest.position.y = 1.18;
      chest.castShadow = true;
      this.heroBody.add(chest);

      [-0.42, 0.42].forEach(sx => {
        const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), goldMat);
        pauldron.position.set(sx, 1.28, 0);
        pauldron.scale.set(1.1, 0.75, 1.1);
        this.heroBody.add(pauldron);
      });

      // 头部与黄金镶边宽檐尖顶巫师帽
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), skinMat);
      head.position.y = 1.54;
      head.castShadow = true;
      this.heroBody.add(head);

      const hatGroup = new THREE.Group();
      hatGroup.position.y = 1.72;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.75, 0.06, 16), robeMat);
      const brimGold = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.03, 6, 24), goldMat);
      brimGold.rotation.x = Math.PI / 2;
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.62, 10), robeMat);
      cone1.position.y = 0.30;
      const coneTip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 8), robeMat);
      coneTip.position.set(-0.10, 0.68, -0.06);
      coneTip.rotation.z = 0.38;
      hatGroup.add(brim, brimGold, cone1, coneTip);
      hatGroup.rotation.x = -0.08;
      this.heroHat = hatGroup;
      this.heroBody.add(hatGroup);

      // 右手星盘长杖
      this.staffGroup = new THREE.Group();
      this.staffGroup.position.set(0.56, 1.05, 0.16);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.72, 8), goldMat);
      const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 20, Math.PI * 1.45), goldMat);
      crescent.position.y = 0.92;
      crescent.rotation.z = 0.4;
      this.staffCrystalMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), this.staffCrystalMat);
      crystal.position.y = 0.92;
      this.staffGlow = this._makeGlowSprite(0x7dd3fc, 0.95, 0.75);
      this.staffGlow.position.y = 0.92;
      this.staffGroup.add(pole, crescent, crystal, this.staffGlow);
      this.staffGroup.rotation.x = 0.18;
      this.heroBody.add(this.staffGroup);

      this.heroRoot.add(this.heroBody);

      // 属性武器附魔：背后扇形悬浮的 3 把寒霜幻影飞剑
      this.enchantOrbit = new THREE.Group();
      this.enchantSwords = [];
      this.enchantMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
      for (let i = 0; i < 3; i++) {
        const sw = new THREE.Group();
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.85, 4), this.enchantMat);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), goldMat);
        guard.position.y = -0.35;
        sw.add(blade, guard);
        this.enchantOrbit.add(sw);
        this.enchantSwords.push(sw);
      }
      this.enchantOrbit.visible = false;
      this.heroRoot.add(this.enchantOrbit);

      // MFF 驱策属性护盾：双层旋转圣印护罩
      this.shieldGroup = new THREE.Group();
      this.shieldShellMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      this.shieldRingMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, wireframe: true, transparent: true, opacity: 0.52 });
      const shGeo = new THREE.IcosahedronGeometry(1.18, 1);
      this.shieldGroup.add(new THREE.Mesh(shGeo, this.shieldShellMat));
      this.shieldGroup.add(new THREE.Mesh(shGeo, this.shieldRingMat));
      this.shieldGroup.position.y = 1.02;
      this.shieldGroup.visible = false;
      this.heroRoot.add(this.shieldGroup);

      this.scene.add(this.heroRoot);
    }

    buildBossModel(archetype) {
      while (this.bossGroup.children.length) {
        this.bossGroup.remove(this.bossGroup.children[0]);
      }
      this.bossLimbs = [];
      this.bossGroup.add(this._makeContactShadow(3.6, 3.6));

      // 脚下大型黄金符文法阵环
      this.bossAuraRing = new THREE.Mesh(
        new THREE.PlaneGeometry(3.9, 3.9),
        new THREE.MeshBasicMaterial({
          map: this.runeCircleTex,
          color: archetype.coreColor,
          transparent: true,
          opacity: 0.52,
          depthWrite: false
        })
      );
      this.bossAuraRing.rotation.x = -Math.PI / 2;
      this.bossAuraRing.position.y = 0.035;
      this.bossGroup.add(this.bossAuraRing);

      this.bossRig = new THREE.Group();
      const mainMat = new THREE.MeshStandardMaterial({
        color: archetype.armorColor,
        roughness: 0.46,
        metalness: 0.42,
        flatShading: true
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: archetype.trimColor || 0xd99b38,
        roughness: 0.34,
        metalness: 0.72,
        flatShading: true
      });
      this.bossArmorMat = mainMat;
      this.bossCoreMat = new THREE.MeshBasicMaterial({ color: archetype.coreColor });

      if (archetype.style === "golem") {
        // 1号：【熔核铁卫 · 厄尔冈】重甲双腿+宽阔胸铠+双兽首熔炉肩甲+双持熔岩重锤
        [-0.68, 0.68].forEach(lx => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.78), mainMat);
          leg.position.set(lx, 0.58, 0);
          leg.castShadow = true;
          this.bossRig.add(leg);
          const knee = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.86), trimMat);
          knee.position.set(lx, 0.95, 0.05);
          this.bossRig.add(knee);
        });

        const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.78, 0.65, 8), trimMat);
        pelvis.position.y = 1.32;
        this.bossRig.add(pelvis);

        const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(1.32, 0), mainMat);
        chest.position.y = 2.28;
        chest.scale.set(1.28, 1.05, 0.92);
        chest.castShadow = true;
        this.bossRig.add(chest);

        // 胸膛太阳熔炉核与辉光
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), this.bossCoreMat);
        core.position.set(0, 2.25, 0.92);
        this.bossRig.add(core);
        const cGlow = this._makeGlowSprite(archetype.coreColor, 2.4, 0.75);
        cGlow.position.set(0, 2.25, 1.05);
        this.bossRig.add(cGlow);

        // 双角铁冠头颅
        const helm = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.78, 0.88), mainMat);
        helm.position.set(0, 3.35, 0.12);
        helm.castShadow = true;
        this.bossRig.add(helm);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.92), this.bossCoreMat);
        visor.position.set(0, 3.38, 0.14);
        this.bossRig.add(visor);
        [-1, 1].forEach(s => {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.15, 6), trimMat);
          horn.position.set(s * 0.68, 3.82, 0.05);
          horn.rotation.z = -s * 0.48;
          this.bossRig.add(horn);

          // 巨型肩甲 + 战锤手臂关节
          const armPivot = new THREE.Group();
          armPivot.position.set(s * 1.72, 2.68, 0);
          const pauldron = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), trimMat);
          pauldron.scale.set(1.15, 0.9, 1.1);
          pauldron.castShadow = true;
          const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.35, 0.68), mainMat);
          forearm.position.set(s * 0.22, -0.95, 0.28);
          forearm.castShadow = true;
          const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 1.35), trimMat);
          hammerHead.position.set(s * 0.25, -1.62, 0.55);
          hammerHead.castShadow = true;
          const hammerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), this.bossCoreMat);
          hammerGem.position.set(s * 0.25, -1.62, 1.24);
          armPivot.add(pauldron, forearm, hammerHead, hammerGem);
          this.bossRig.add(armPivot);
          this.bossLimbs.push({ group: armPivot, side: s, mode: "swing" });
        });
      } else if (archetype.style === "prism") {
        // 2号：【霜棘魔像 · 凛冬之冠】修长多棱冰晶女皇躯体 + 6片孔雀开屏悬浮冰翼 + 极光皇冠
        const skirt = new THREE.Mesh(new THREE.ConeGeometry(1.12, 2.1, 8), mainMat);
        skirt.position.y = 1.15;
        skirt.castShadow = true;
        this.bossRig.add(skirt);

        const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.96, 0), trimMat);
        torso.position.y = 2.45;
        torso.scale.set(0.95, 1.28, 0.78);
        torso.castShadow = true;
        this.bossRig.add(torso);

        const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), this.bossCoreMat);
        heart.position.set(0, 2.48, 0.68);
        this.bossRig.add(heart);
        const hGlow = this._makeGlowSprite(archetype.coreColor, 2.3, 0.78);
        hGlow.position.set(0, 2.48, 0.85);
        this.bossRig.add(hGlow);

        // 七曜冰冠头雕
        const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 1), mainMat);
        head.position.y = 3.55;
        this.bossRig.add(head);
        for (let c = -2; c <= 2; c++) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.68 - Math.abs(c) * 0.1, 4), this.bossCoreMat);
          spike.position.set(c * 0.22, 4.02 - Math.abs(c) * 0.06, 0);
          spike.rotation.z = -c * 0.18;
          this.bossRig.add(spike);
        }

        // 背后 6 片孔雀开屏浮游冰晶巨刃
        for (let i = 0; i < 6; i++) {
          const side = i < 3 ? -1 : 1;
          const tier = i % 3;
          const wingPivot = new THREE.Group();
          wingPivot.position.set(side * (1.25 + tier * 0.48), 2.85 - tier * 0.35, -0.45);
          const blade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.15, 4), this.bossCoreMat);
          blade.rotation.z = -side * (0.48 + tier * 0.26);
          const frame = new THREE.Mesh(new THREE.ConeGeometry(0.33, 1.55, 4), trimMat);
          frame.rotation.z = blade.rotation.z;
          wingPivot.add(blade, frame);
          this.bossRig.add(wingPivot);
          this.bossLimbs.push({ group: wingPivot, side, tier, mode: "wing" });
        }
      } else {
        // 3号：【狂岚统领 · 迦楼罗】黄金神鸟圣躯 + 双层旋转天球仪金环 + 四翼翠风羽刃
        const pedestal = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.6, 8), trimMat);
        pedestal.position.y = 1.05;
        pedestal.rotation.x = Math.PI;
        this.bossRig.add(pedestal);

        const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(1.08, 0), mainMat);
        chest.position.y = 2.38;
        chest.scale.set(1.15, 1.18, 0.85);
        chest.castShadow = true;
        this.bossRig.add(chest);

        const mask = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), trimMat);
        mask.position.set(0, 3.55, 0.15);
        this.bossRig.add(mask);
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 4), this.bossCoreMat);
        crest.position.set(0, 4.12, 0.15);
        this.bossRig.add(crest);

        // 倾斜高速旋转的风暴天球仪双环
        for (let rIdx = 0; rIdx < 2; rIdx++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95 + rIdx * 0.28, 0.065, 8, 36), trimMat);
          ring.position.y = 2.35;
          ring.rotation.x = rIdx === 0 ? 0.65 : -0.65;
          this.bossRig.add(ring);
          this.bossLimbs.push({ group: ring, side: rIdx === 0 ? 1 : -1, mode: "gyro" });
        }

        // 四片分层黄金翡翠神翼
        [-1, 1].forEach(s => {
          [0, 1].forEach(layer => {
            const wGroup = new THREE.Group();
            wGroup.position.set(s * 1.05, 2.75 - layer * 0.52, -0.25);
            for (let f = 0; f < 3; f++) {
              const feather = new THREE.Mesh(
                new THREE.BoxGeometry(1.65 - f * 0.28, 0.18, 0.36),
                f === 0 ? trimMat : this.bossCoreMat
              );
              feather.position.set(s * (0.85 + f * 0.22), -f * 0.22, 0);
              feather.rotation.z = s * (0.24 - f * 0.14);
              feather.castShadow = true;
              wGroup.add(feather);
            }
            this.bossRig.add(wGroup);
            this.bossLimbs.push({ group: wGroup, side: s, tier: layer, mode: "flap" });
          });
        });
      }

      this.bossGroup.add(this.bossRig);
    }

    _initAimReticles() {
      this.aimGroup = new THREE.Group();
      this.aimGroup.visible = false;

      // 1. 圆形双层旋转符文瞄准阵
      this.circleReticle = new THREE.Group();
      this.circleOuter = new THREE.Mesh(
        new THREE.PlaneGeometry(2.05, 2.05),
        new THREE.MeshBasicMaterial({
          map: this.runeCircleTex,
          color: 0xfef08a,
          transparent: true,
          opacity: 0.92,
          depthWrite: false
        })
      );
      this.circleOuter.rotation.x = -Math.PI / 2;
      this.circleFill = new THREE.Mesh(
        new THREE.CircleGeometry(0.98, 40),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      this.circleFill.rotation.x = -Math.PI / 2;
      this.circleReticle.add(this.circleFill, this.circleOuter);
      this.circleReticle.position.y = 0.06;

      // 2. 扇形烈焰锥区瞄准器
      this.coneReticle = new THREE.Group();
      const coneFillGeo = new THREE.CircleGeometry(1, 32, -Math.PI / 4.8, (Math.PI * 2) / 4.8);
      this.coneFill = new THREE.Mesh(
        coneFillGeo,
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
      );
      this.coneFill.rotation.x = -Math.PI / 2;
      const coneArc = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.0, 32, 1, -Math.PI / 4.8, (Math.PI * 2) / 4.8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false })
      );
      coneArc.rotation.x = -Math.PI / 2;
      this.coneReticle.add(this.coneFill, coneArc);
      this.coneReticle.position.y = 0.06;

      // 3. 自身附魔星盘环
      this.selfReticle = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 2.8),
        new THREE.MeshBasicMaterial({
          map: this.runeCircleTex,
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.92,
          depthWrite: false
        })
      );
      this.selfReticle.rotation.x = -Math.PI / 2;
      this.selfReticle.position.y = 0.065;

      this.aimGroup.add(this.circleReticle, this.coneReticle, this.selfReticle);
      this.scene.add(this.aimGroup);
    }

    screenToGround(clientX, clientY) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera({ x: nx, y: ny }, this.camera);
      const out = new THREE.Vector3();
      if (!this.raycaster.ray.intersectPlane(this.groundPlane, out)) {
        return new THREE.Vector3(0, 0, 0);
      }
      out.x = Math.max(-BOUNDS.x, Math.min(BOUNDS.x, out.x));
      out.z = Math.max(-BOUNDS.z, Math.min(BOUNDS.z, out.z));
      return out;
    }

    worldToScreen(wx, wy, wz) {
      const v = new THREE.Vector3(wx, wy, wz).project(this.camera);
      const w = this.container.clientWidth || 400;
      const h = this.container.clientHeight || 600;
      return {
        x: (v.x * 0.5 + 0.5) * w,
        y: (-v.y * 0.5 + 0.5) * h
      };
    }

    updateAimVisual(card, heroPos, targetPos, nowSec) {
      if (!card) {
        this.aimGroup.visible = false;
        return;
      }
      this.aimGroup.visible = true;
      this.circleReticle.visible = false;
      this.coneReticle.visible = false;
      this.selfReticle.visible = false;

      if (card.aimType === "self") {
        this.selfReticle.visible = true;
        this.selfReticle.position.set(heroPos.x, 0.07, heroPos.z);
        this.selfReticle.rotation.z = nowSec * 2.2;
      } else if (card.aimType === "cone") {
        this.coneReticle.visible = true;
        this.coneReticle.position.set(heroPos.x, 0.065, heroPos.z);
        const ang = Math.atan2(targetPos.z - heroPos.z, targetPos.x - heroPos.x);
        this.coneReticle.rotation.y = -ang;
        this.coneReticle.scale.setScalar(card.radius);
      } else {
        this.circleReticle.visible = true;
        this.circleReticle.position.set(targetPos.x, 0.065, targetPos.z);
        this.circleReticle.scale.setScalar(card.radius);
        this.circleOuter.rotation.z = nowSec * 1.6;
        this.circleFill.material.color.setHex(card.vfxColor);
      }
    }

    spawnRollAfterimage(x, z, rotY) {
      const ghost = new THREE.Mesh(
        new THREE.ConeGeometry(0.52, 1.55, 8),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.48, depthWrite: false })
      );
      ghost.position.set(x, 0.85, z);
      ghost.rotation.y = rotY;
      this.vfxGroup.add(ghost);
      this.afterimages.push({ mesh: ghost, life: 0.26, maxLife: 0.26 });
    }

    spawnRingShockwave(x, z, radius, colorHex, duration = 0.42) {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.25, 1.0, 40),
        new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.08, z);
      this.vfxGroup.add(mesh);
      this.vfxList.push({ type: "ring", mesh, maxR: radius, t: 0, dur: duration });
    }

    spawnGroundTelegraph(x, z, radius, duration) {
      const group = new THREE.Group();
      const border = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.92, radius, 40),
        new THREE.MeshBasicMaterial({ color: 0xff5733, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
      );
      border.rotation.x = -Math.PI / 2;
      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 40),
        new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.26, depthWrite: false })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.scale.setScalar(0.05);
      group.add(border, inner);
      group.position.set(x, 0.048, z);
      this.vfxGroup.add(group);
      this.vfxList.push({ type: "telegraph", group, inner, t: 0, dur: duration });
    }

    spawnIceSpikesVFX(x, z, radius) {
      this.spawnRingShockwave(x, z, radius, 0x7dd3fc, 0.45);
      const group = new THREE.Group();
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x0284c7,
        emissiveIntensity: 0.72,
        roughness: 0.18,
        flatShading: true
      });
      for (let i = 0; i < 11; i++) {
        const a = (i / 10) * Math.PI * 2;
        const dist = i === 0 ? 0 : radius * (0.36 + (i % 2) * 0.34);
        const h = i === 0 ? 3.4 : 2.3;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.36, h, 5), iceMat);
        spike.position.set(Math.cos(a) * dist, h * 0.48, Math.sin(a) * dist);
        spike.rotation.x = (Math.random() - 0.5) * 0.32;
        spike.rotation.z = (Math.random() - 0.5) * 0.32;
        group.add(spike);
      }
      group.position.set(x, -1.8, z);
      this.vfxGroup.add(group);
      this.vfxList.push({ type: "spikes", group, t: 0, dur: 0.78 });
    }

    spawnFireTornadoVFX(heroPos, dirAngle, radius) {
      const group = new THREE.Group();
      const outerMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.78, wireframe: true });
      const innerMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.55 });
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 0.42, 4.1, 14, 3, true), outerMat);
      cone.position.y = 2.05;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.25, 3.6, 10, 1, true), innerMat);
      core.position.y = 1.85;
      const glow = this._makeGlowSprite(0xf97316, 4.2, 0.75);
      glow.position.y = 1.6;
      group.add(cone, core, glow);
      const cx = heroPos.x + Math.cos(dirAngle) * (radius * 0.52);
      const cz = heroPos.z + Math.sin(dirAngle) * (radius * 0.52);
      group.position.set(cx, 0, cz);
      this.vfxGroup.add(group);
      this.spawnRingShockwave(cx, cz, radius * 0.65, 0xfb923c, 0.45);
      this.vfxList.push({ type: "tornado", group, t: 0, dur: 0.7 });
    }

    spawnMeteorDropVFX(tx, tz, colorHex, onImpact) {
      const group = new THREE.Group();
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.72, 0),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      const aura = this._makeGlowSprite(colorHex, 3.1, 0.9);
      group.add(rock, aura);
      const sx = tx + (Math.random() - 0.5) * 2.8;
      const sz = tz - 4.2;
      group.position.set(sx, 14.5, sz);
      this.vfxGroup.add(group);
      this.vfxList.push({ type: "meteor", group, sx, sz, tx, tz, t: 0, dur: 0.34, onImpact });
    }

    spawnBurstParticles(x, y, z, colorHex, count = 12) {
      const geo = new THREE.OctahedronGeometry(0.16, 0);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        const a = Math.random() * Math.PI * 2;
        const spd = 2.8 + Math.random() * 6.8;
        const vy = 2.4 + Math.random() * 5.2;
        this.vfxGroup.add(m);
        this.vfxList.push({
          type: "particle",
          mesh: m,
          vx: Math.cos(a) * spd,
          vy,
          vz: Math.sin(a) * spd,
          t: 0,
          dur: 0.38 + Math.random() * 0.25
        });
      }
    }

    createBulletMesh(colorHex, size = 0.26, isEnemy = false) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(
        isEnemy ? new THREE.SphereGeometry(size, 12, 10) : new THREE.OctahedronGeometry(size, 0),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      const glow = this._makeGlowSprite(colorHex, size * 4.6, 0.88);
      group.add(core, glow);
      if (isEnemy) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(size * 1.15, size * 1.5, 16),
          new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
        );
        ring.rotation.x = -Math.PI / 2;
        group.add(ring);
      }
      this.bulletGroup.add(group);
      return group;
    }

    removeBulletMesh(mesh) {
      this.bulletGroup.remove(mesh);
    }

    kickShake(amount, zoom = 0) {
      this.shakeAmp = Math.max(this.shakeAmp, amount);
      this.zoomKick = Math.max(this.zoomKick, zoom);
    }

    stepAndRender(dt, rawDt, nowSec, state) {
      // 神殿圣火与占星环动态动画
      this.brazierFlames.forEach(item => {
        if (item.mesh) {
          item.mesh.rotation.y += rawDt * 3.8;
          const s = 0.92 + Math.sin(nowSec * 9.5 + item.seed) * 0.16;
          item.mesh.scale.set(0.85 * s, 1.45 * s, 0.85 * s);
          item.glow.scale.setScalar(2.6 * s);
        } else if (item.ring) {
          item.ring.rotation.y += rawDt * 1.6;
          item.ring.rotation.x = Math.sin(nowSec * 1.5 + item.seed) * 0.45;
        }
      });

      const { hero, boss } = state;
      // 主角骨骼步态与施法动画
      this.heroRoot.position.set(hero.x, 0, hero.z);
      this.heroCompass.rotation.z = -nowSec * 0.8;
      this.heroBody.rotation.y = hero.facing;

      if (hero.rolling > 0) {
        this.heroBody.position.y = 0.22;
        this.heroBody.rotation.x = (1 - hero.rolling / hero.rollDur) * Math.PI * 2;
      } else {
        this.heroBody.rotation.x = hero.moving ? 0.12 : 0;
        this.heroBody.position.y = hero.moving ? Math.abs(Math.sin(nowSec * 11)) * 0.14 : Math.sin(nowSec * 3) * 0.03;
        const stride = hero.moving ? Math.sin(nowSec * 14) * 0.35 : 0;
        this.heroLegs[0].rotation.x = stride;
        this.heroLegs[1].rotation.x = -stride;
        this.heroHat.rotation.z = Math.sin(nowSec * 5) * 0.05;
      }

      // 寒霜浮游飞剑阵
      if (hero.weaponEnchant) {
        this.enchantOrbit.visible = true;
        this.staffCrystalMat.color.setHex(hero.weaponEnchant.colorHex);
        this.staffGlow.material.color.setHex(hero.weaponEnchant.colorHex);
        this.enchantOrbit.position.y = 1.42;
        this.enchantSwords.forEach((sw, i) => {
          const a = nowSec * 4.2 + (i * Math.PI * 2) / 3;
          sw.position.set(Math.cos(a) * 1.08, Math.sin(nowSec * 6 + i) * 0.12, Math.sin(a) * 1.08);
          sw.rotation.y = -a;
          sw.rotation.x = 0.35;
        });
      } else {
        this.enchantOrbit.visible = false;
        this.staffCrystalMat.color.setHex(0xfde047);
        this.staffGlow.material.color.setHex(0xf59e0b);
      }

      // 驱策圣印护罩
      if (hero.driveShield && hero.driveShield.remain > 0) {
        this.shieldGroup.visible = true;
        this.shieldShellMat.color.setHex(hero.driveShield.colorHex);
        this.shieldRingMat.color.setHex(hero.driveShield.colorHex);
        this.shieldGroup.rotation.y += rawDt * 1.6;
      } else {
        this.shieldGroup.visible = false;
      }

      // Boss 多关节动态与 HEAT / BREAK 姿态
      if (this.bossRig && boss) {
        this.bossGroup.position.set(boss.x, 0, boss.z);
        this.bossAuraRing.rotation.z = nowSec * (boss.state === "break" ? 2.4 : 0.65);

        if (boss.state === "break") {
          this.bossRig.position.set(0, -0.52, 0);
          this.bossRig.rotation.x = 0.38;
          this.bossArmorMat.emissive.setHex(0x451a03);
          this.bossAuraRing.material.color.setHex(0xfde047);
          this.bossAuraRing.scale.setScalar(1.22 + Math.sin(nowSec * 10) * 0.05);
        } else {
          const jitter = boss.heatRemain > 0 ? (Math.random() - 0.5) * 0.11 : 0;
          this.bossRig.position.set(jitter, Math.sin(nowSec * 2.6) * 0.12, 0);
          this.bossRig.rotation.x = 0;
          this.bossRig.rotation.y = Math.atan2(hero.x - boss.x, hero.z - boss.z);
          this.bossAuraRing.scale.setScalar(1.0);

          if (boss.hitFlash > 0) {
            this.bossArmorMat.emissive.setHex(0xfff7ed);
          } else if (boss.heatRemain > 0) {
            this.bossArmorMat.emissive.setHex(0x9a3412);
            this.bossAuraRing.material.color.setHex(0xf97316);
          } else {
            this.bossArmorMat.emissive.setHex(0x000000);
            this.bossAuraRing.material.color.setHex(boss.archetype.coreColor);
          }
        }

        // Boss 肢体/羽翼动画
        this.bossLimbs.forEach(limb => {
          if (limb.mode === "swing") {
            limb.group.rotation.x = boss.state === "break" ? 0.65 : Math.sin(nowSec * 3.4 + limb.side) * 0.28;
          } else if (limb.mode === "wing") {
            limb.group.position.y = (2.85 - limb.tier * 0.35) + Math.sin(nowSec * 4.2 + limb.tier) * 0.18;
          } else if (limb.mode === "gyro") {
            limb.group.rotation.z += rawDt * 2.6 * limb.side;
          } else if (limb.mode === "flap") {
            limb.group.rotation.z = limb.side * Math.sin(nowSec * 5.2 + limb.tier) * 0.22;
          }
        });
      }

      // 残影衰减
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        const af = this.afterimages[i];
        af.life -= rawDt;
        if (af.life <= 0) {
          this.vfxGroup.remove(af.mesh);
          this.afterimages.splice(i, 1);
        } else {
          af.mesh.material.opacity = (af.life / af.maxLife) * 0.46;
        }
      }

      // 3D 特效更新
      for (let i = this.vfxList.length - 1; i >= 0; i--) {
        const v = this.vfxList[i];
        v.t += v.type === "telegraph" ? dt : rawDt;
        const p = Math.min(1, v.t / v.dur);
        if (v.type === "ring") {
          v.mesh.scale.setScalar(0.25 + p * v.maxR);
          v.mesh.material.opacity = (1 - p) * 0.88;
        } else if (v.type === "telegraph") {
          v.inner.scale.setScalar(Math.max(0.05, p));
        } else if (v.type === "spikes") {
          const lift = p < 0.22 ? p / 0.22 : p > 0.76 ? 1 - (p - 0.76) / 0.24 : 1;
          v.group.position.y = -1.8 + lift * 1.8;
        } else if (v.type === "tornado") {
          v.group.rotation.y += rawDt * 15;
          v.group.scale.set(1 + p * 0.35, 1, 1 + p * 0.35);
        } else if (v.type === "meteor") {
          v.group.position.set(
            v.sx + (v.tx - v.sx) * p,
            14.5 * (1 - p),
            v.sz + (v.tz - v.sz) * p
          );
          v.group.rotation.x += rawDt * 9;
          if (p >= 1 && v.onImpact) {
            v.onImpact();
            v.onImpact = null;
          }
        } else if (v.type === "particle") {
          v.mesh.position.x += v.vx * rawDt;
          v.mesh.position.y += v.vy * rawDt;
          v.mesh.position.z += v.vz * rawDt;
          v.vy -= 14 * rawDt;
          v.mesh.scale.setScalar(1 - p * 0.85);
        }
        if (v.t >= v.dur) {
          this.vfxGroup.remove(v.mesh || v.group);
          this.vfxList.splice(i, 1);
        }
      }

      // 相机震屏与正交缩放特写微推（Orthographic zoom）
      const sx = this.shakeAmp > 0.01 ? (Math.random() - 0.5) * this.shakeAmp : 0;
      const sz = this.shakeAmp > 0.01 ? (Math.random() - 0.5) * this.shakeAmp : 0;
      this.shakeAmp *= 0.84;
      this.zoomKick *= 0.88;
      this.camera.zoom = 1 + this.zoomKick * 0.11;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(this.baseCamPos.x + sx, this.baseCamPos.y, this.baseCamPos.z + sz);
      this.camera.lookAt(this.baseLookAt);

      this.renderer.render(this.scene, this.camera);
    }
  }

  window.Scene25D = Scene25D;
})();
