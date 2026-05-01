const ThreeEngine = (function() {
    'use strict';

    const CONFIG = {
        X_RANGE: 20,
        Z_RANGE: 20,
        Y_SCALE: 1,
        TUBE_SEGMENTS: 200,
        TUBE_RADIUS: 0.08,
        TUBE_RADIAL_SEGMENTS: 12,
        PARTICLE_COUNT: 300,
        GRID_SIZE: 20,
        GRID_DIVISIONS: 20,
        AXIS_LENGTH: 10,
        LIGHT_INTENSITY: 1.0,
        ANIMATION_SPEED: 0.5,
        GLOW_INTENSITY: 2.0,
        HAPTIC_FEEDBACK: true
    };

    let scene = null;
    let camera = null;
    let renderer = null;
    let xrSession = null;
    let xrReferenceSpace = null;
    let container = null;
    let width = 0;
    let height = 0;
    let animationId = null;

    let parabolaTube = null;
    let parabolaMesh = null;
    let vertexMarker = null;
    let rootMarkers = [];
    let userRootMarkers = [];
    let gridHelper = null;
    let axisHelpers = [];
    let particleSystem = null;
    let lightStrip = null;

    let riemannSurface = null;
    let heatmapPlane = null;
    let heatmapData = [];
    let hologramOverlay = null;
    let recommendationMessage = null;

    let state = {
        a: 1, b: 0, c: 0,
        xMin: -10, xMax: 10,
        yMin: -10, yMax: 10,
        realRoots: [],
        userRoots: [],
        time: 0,
        isVR: false,
        isAR: false,
        showRiemannSurface: false,
        showHeatmap: false,
        cognitiveState: 'neutral',
        attentionScore: 0.5,
        confusionScore: 0.0
    };

    let bciState = {
        isConnected: false,
        deviceType: null,
        attentionHistory: [],
        confusionHistory: [],
        maxHistoryLength: 100
    };

    let xrState = {
        inputSources: [],
        controllers: [],
        raycasters: [],
        tempMatrix: new THREE.Matrix4(),
        tempVector: new THREE.Vector3(),
        tempQuaternion: new THREE.Quaternion(),
        selectedObject: null,
        grabStartPosition: new THREE.Vector3(),
        grabStartCoefficients: { a: 1, b: 0, c: 0 }
    };

    let callbacks = {
        onCoefficientsChange: null,
        onUserRootsChange: null,
        onGrabStart: null,
        onGrabEnd: null,
        onCognitiveStateChange: null,
        onAttentionChange: null,
        onConfusionChange: null,
        onRecommendationTriggered: null
    };

    function init(containerElement) {
        container = containerElement;
        width = container.clientWidth;
        height = container.clientHeight;

        initScene();
        initLights();
        initGrid();
        initParticles();
        initParabola();
        initRenderTargets();
        initControls();

        animate();

        window.addEventListener('resize', onResize);
    }

    function initScene() {
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0f172a);
        scene.fog = new THREE.FogExp2(0x0f172a, 0.03);

        camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
        camera.position.set(0, 5, 15);
        camera.lookAt(0, 0, 0);

        renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
            xrCompatible: true
        });
        renderer.setSize(width, height);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.2;

        container.appendChild(renderer.domElement);
    }

    function initLights() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
        scene.add(ambientLight);

        const mainLight = new THREE.DirectionalLight(0xffffff, CONFIG.LIGHT_INTENSITY);
        mainLight.position.set(5, 10, 5);
        mainLight.castShadow = true;
        mainLight.shadow.mapSize.width = 2048;
        mainLight.shadow.mapSize.height = 2048;
        mainLight.shadow.camera.near = 0.5;
        mainLight.shadow.camera.far = 50;
        mainLight.shadow.camera.left = -20;
        mainLight.shadow.camera.right = 20;
        mainLight.shadow.camera.top = 20;
        mainLight.shadow.camera.bottom = -20;
        scene.add(mainLight);

        const blueLight = new THREE.PointLight(0x6366f1, 1.5, 30);
        blueLight.position.set(-5, 5, 0);
        scene.add(blueLight);

        const greenLight = new THREE.PointLight(0x10b981, 1.0, 20);
        greenLight.position.set(5, 3, 5);
        scene.add(greenLight);

        const pinkLight = new THREE.PointLight(0xec4899, 0.8, 15);
        pinkLight.position.set(0, 8, -5);
        scene.add(pinkLight);
    }

    function initGrid() {
        const gridMaterial = new THREE.LineBasicMaterial({
            color: 0x475569,
            transparent: true,
            opacity: 0.5
        });

        gridHelper = new THREE.GridHelper(CONFIG.GRID_SIZE, CONFIG.GRID_DIVISIONS, 0x6366f1, 0x475569);
        gridHelper.position.y = -0.01;
        scene.add(gridHelper);

        const xAxisPoints = [];
        xAxisPoints.push(new THREE.Vector3(-CONFIG.AXIS_LENGTH, 0, 0));
        xAxisPoints.push(new THREE.Vector3(CONFIG.AXIS_LENGTH, 0, 0));
        const xAxisGeometry = new THREE.BufferGeometry().setFromPoints(xAxisPoints);
        const xAxisMaterial = new THREE.LineBasicMaterial({ color: 0xef4444, linewidth: 2 });
        const xAxis = new THREE.Line(xAxisGeometry, xAxisMaterial);
        scene.add(xAxis);
        axisHelpers.push(xAxis);

        const yAxisPoints = [];
        yAxisPoints.push(new THREE.Vector3(0, -CONFIG.AXIS_LENGTH / 2, 0));
        yAxisPoints.push(new THREE.Vector3(0, CONFIG.AXIS_LENGTH, 0));
        const yAxisGeometry = new THREE.BufferGeometry().setFromPoints(yAxisPoints);
        const yAxisMaterial = new THREE.LineBasicMaterial({ color: 0x10b981, linewidth: 2 });
        const yAxis = new THREE.Line(yAxisGeometry, yAxisMaterial);
        scene.add(yAxis);
        axisHelpers.push(yAxis);

        const zAxisPoints = [];
        zAxisPoints.push(new THREE.Vector3(0, 0, -CONFIG.AXIS_LENGTH));
        zAxisPoints.push(new THREE.Vector3(0, 0, CONFIG.AXIS_LENGTH));
        const zAxisGeometry = new THREE.BufferGeometry().setFromPoints(zAxisPoints);
        const zAxisMaterial = new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 2 });
        const zAxis = new THREE.Line(zAxisGeometry, zAxisMaterial);
        scene.add(zAxis);
        axisHelpers.push(zAxis);
    }

    function initParticles() {
        const particleGeometry = new THREE.BufferGeometry();
        const positions = new Float32Array(CONFIG.PARTICLE_COUNT * 3);
        const colors = new Float32Array(CONFIG.PARTICLE_COUNT * 3);
        const sizes = new Float32Array(CONFIG.PARTICLE_COUNT);

        const colorOptions = [
            new THREE.Color(0x6366f1),
            new THREE.Color(0x10b981),
            new THREE.Color(0xf59e0b),
            new THREE.Color(0xec4899),
            new THREE.Color(0x8b5cf6)
        ];

        for (let i = 0; i < CONFIG.PARTICLE_COUNT; i++) {
            const i3 = i * 3;
            const radius = Math.random() * 15 + 2;
            const angle = Math.random() * Math.PI * 2;
            const y = (Math.random() - 0.5) * 10;

            positions[i3] = Math.cos(angle) * radius;
            positions[i3 + 1] = y;
            positions[i3 + 2] = Math.sin(angle) * radius;

            const color = colorOptions[Math.floor(Math.random() * colorOptions.length)];
            colors[i3] = color.r;
            colors[i3 + 1] = color.g;
            colors[i3 + 2] = color.b;

            sizes[i] = Math.random() * 0.1 + 0.02;
        }

        particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particleGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        particleGeometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        const particleMaterial = new THREE.PointsMaterial({
            size: 0.1,
            vertexColors: true,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true
        });

        particleSystem = new THREE.Points(particleGeometry, particleMaterial);
        scene.add(particleSystem);
    }

    class ParabolaCurve extends THREE.Curve {
        constructor(a, b, c, xMin, xMax) {
            super();
            this.a = a;
            this.b = b;
            this.c = c;
            this.xMin = xMin;
            this.xMax = xMax;
        }

        getPoint(t, optionalTarget = new THREE.Vector3()) {
            const x = this.xMin + (this.xMax - this.xMin) * t;
            const y = (this.a * x * x + this.b * x + this.c) * CONFIG.Y_SCALE;
            const z = Math.sin(t * Math.PI * 2) * 0.3;
            
            return optionalTarget.set(x, y, z);
        }
    }

    function initParabola() {
        updateParabolaMesh();

        const vertexGeometry = new THREE.IcosahedronGeometry(0.3, 2);
        const vertexMaterial = new THREE.MeshStandardMaterial({
            color: 0xec4899,
            emissive: 0xec4899,
            emissiveIntensity: 0.5,
            metalness: 0.3,
            roughness: 0.4
        });
        vertexMarker = new THREE.Mesh(vertexGeometry, vertexMaterial);
        vertexMarker.userData.type = 'vertex';
        vertexMarker.userData.draggable = true;
        scene.add(vertexMarker);

        const vertexRingGeometry = new THREE.RingGeometry(0.4, 0.5, 32);
        const vertexRingMaterial = new THREE.MeshBasicMaterial({
            color: 0xec4899,
            transparent: true,
            opacity: 0.7,
            side: THREE.DoubleSide
        });
        const vertexRing = new THREE.Mesh(vertexRingGeometry, vertexRingMaterial);
        vertexRing.rotation.x = Math.PI / 2;
        vertexMarker.add(vertexRing);
    }

    function updateParabolaMesh() {
        if (parabolaMesh) {
            scene.remove(parabolaMesh);
            parabolaMesh.geometry.dispose();
            parabolaMesh.material.dispose();
        }

        if (lightStrip) {
            scene.remove(lightStrip);
            lightStrip.geometry.dispose();
            lightStrip.material.dispose();
        }

        const curve = new ParabolaCurve(state.a, state.b, state.c, state.xMin, state.xMax);
        
        const tubeGeometry = new THREE.TubeGeometry(
            curve,
            CONFIG.TUBE_SEGMENTS,
            CONFIG.TUBE_RADIUS,
            CONFIG.TUBE_RADIAL_SEGMENTS,
            false
        );

        const colors = [];
        const color1 = new THREE.Color(0x6366f1);
        const color2 = new THREE.Color(0x8b5cf6);
        const color3 = new THREE.Color(0x10b981);

        const positions = tubeGeometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
            const t = (i % (CONFIG.TUBE_RADIAL_SEGMENTS + 1)) / CONFIG.TUBE_RADIAL_SEGMENTS;
            const segmentT = Math.floor(i / (CONFIG.TUBE_RADIAL_SEGMENTS + 1)) / CONFIG.TUBE_SEGMENTS;
            
            let color;
            if (segmentT < 0.5) {
                color = color1.clone().lerp(color2, segmentT * 2);
            } else {
                color = color2.clone().lerp(color3, (segmentT - 0.5) * 2);
            }
            
            colors.push(color.r, color.g, color.b);
        }
        tubeGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

        const tubeMaterial = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            vertexColors: true,
            transparent: true,
            opacity: 0.85,
            transmission: 0.3,
            roughness: 0.1,
            metalness: 0.2,
            clearcoat: 1.0,
            clearcoatRoughness: 0.1,
            reflectivity: 0.5,
            ior: 1.5,
            side: THREE.DoubleSide
        });

        parabolaMesh = new THREE.Mesh(tubeGeometry, tubeMaterial);
        parabolaMesh.userData.type = 'parabola';
        parabolaMesh.userData.draggable = true;
        scene.add(parabolaMesh);

        createLightStrip(curve);
    }

    function createLightStrip(curve) {
        const stripPoints = [];
        for (let t = 0; t <= 1; t += 0.01) {
            const point = curve.getPoint(t);
            stripPoints.push(point);
        }

        const stripGeometry = new THREE.BufferGeometry().setFromPoints(stripPoints);
        
        const stripMaterial = new THREE.LineBasicMaterial({
            color: 0x6366f1,
            transparent: true,
            opacity: 0.9,
            linewidth: 2
        });

        lightStrip = new THREE.Line(stripGeometry, stripMaterial);
        scene.add(lightStrip);
    }

    function initRenderTargets() {
        const bloomPass = {
            enabled: false
        };
    }

    function initControls() {
        let isDragging = false;
        let previousMousePosition = { x: 0, y: 0 };
        let cameraAngle = { theta: 0, phi: Math.PI / 4 };
        let cameraDistance = 20;
        let cameraTarget = new THREE.Vector3(0, 2, 0);

        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();
        let selectedObject = null;
        let dragStartPosition = new THREE.Vector3();

        function onMouseDown(event) {
            const rect = renderer.domElement.getBoundingClientRect();
            mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

            raycaster.setFromCamera(mouse, camera);
            const intersects = raycaster.intersectObjects([
                parabolaMesh,
                vertexMarker,
                ...rootMarkers,
                ...userRootMarkers
            ], true);

            if (intersects.length > 0) {
                let object = intersects[0].object;
                while (object.parent && object.userData.type === undefined) {
                    object = object.parent;
                }

                if (object.userData.draggable) {
                    selectedObject = object;
                    dragStartPosition.copy(intersects[0].point);
                    
                    if (callbacks.onGrabStart) {
                        callbacks.onGrabStart(object.userData.type);
                    }

                    if (object.userData.type === 'vertex') {
                        xrState.grabStartCoefficients = { a: state.a, b: state.b, c: state.c };
                    }
                }
            }

            isDragging = true;
            previousMousePosition = { x: event.clientX, y: event.clientY };
        }

        function onMouseMove(event) {
            const rect = renderer.domElement.getBoundingClientRect();
            mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

            if (selectedObject) {
                raycaster.setFromCamera(mouse, camera);
                
                const plane = new THREE.Plane(
                    new THREE.Vector3(0, 0, 1),
                    0
                );
                const intersectionPoint = new THREE.Vector3();
                raycaster.ray.intersectPlane(plane, intersectionPoint);

                if (intersectionPoint) {
                    if (selectedObject === vertexMarker || selectedObject === parabolaMesh) {
                        const dx = intersectionPoint.x - dragStartPosition.x;
                        const dy = intersectionPoint.y - dragStartPosition.y;

                        const newA = Math.max(0.1, xrState.grabStartCoefficients.a + dy * 0.1);
                        const newB = xrState.grabStartCoefficients.b - dx * 0.5;

                        setCoefficients(newA, newB, state.c);
                        
                        if (callbacks.onCoefficientsChange) {
                            callbacks.onCoefficientsChange({ a: state.a, b: state.b, c: state.c });
                        }
                    } else if (selectedObject.userData.type === 'user_root') {
                        const index = selectedObject.userData.index;
                        state.userRoots[index] = roundToSnap(intersectionPoint.x);
                        updateUserRootMarkers();
                        
                        if (callbacks.onUserRootsChange) {
                            callbacks.onUserRootsChange(state.userRoots);
                        }
                    }
                }
            } else if (isDragging && !selectedObject) {
                const deltaX = event.clientX - previousMousePosition.x;
                const deltaY = event.clientY - previousMousePosition.y;

                cameraAngle.theta -= deltaX * 0.01;
                cameraAngle.phi = Math.max(0.1, Math.min(Math.PI - 0.1, cameraAngle.phi + deltaY * 0.01));

                updateCameraPosition();
            }

            previousMousePosition = { x: event.clientX, y: event.clientY };
        }

        function onMouseUp() {
            if (selectedObject && callbacks.onGrabEnd) {
                callbacks.onGrabEnd();
            }
            selectedObject = null;
            isDragging = false;
        }

        function onWheel(event) {
            event.preventDefault();
            cameraDistance = Math.max(5, Math.min(50, cameraDistance + event.deltaY * 0.02));
            updateCameraPosition();
        }

        function updateCameraPosition() {
            camera.position.x = cameraTarget.x + cameraDistance * Math.sin(cameraAngle.theta) * Math.sin(cameraAngle.phi);
            camera.position.y = cameraTarget.y + cameraDistance * Math.cos(cameraAngle.phi);
            camera.position.z = cameraTarget.z + cameraDistance * Math.cos(cameraAngle.theta) * Math.sin(cameraAngle.phi);
            camera.lookAt(cameraTarget);
        }

        renderer.domElement.addEventListener('mousedown', onMouseDown);
        renderer.domElement.addEventListener('mousemove', onMouseMove);
        renderer.domElement.addEventListener('mouseup', onMouseUp);
        renderer.domElement.addEventListener('mouseleave', onMouseUp);
        renderer.domElement.addEventListener('wheel', onWheel);

        updateCameraPosition();
    }

    function roundToSnap(value) {
        const snap = 0.1;
        return Math.round(value / snap) * snap;
    }

    function onResize() {
        width = container.clientWidth;
        height = container.clientHeight;
        
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        
        renderer.setSize(width, height);
    }

    function createRiemannSurface() {
        if (riemannSurface) {
            scene.remove(riemannSurface);
            if (riemannSurface.geometry) riemannSurface.geometry.dispose();
            if (riemannSurface.material) riemannSurface.material.dispose();
        }

        const a = state.a;
        const b = state.b;
        const c = state.c;
        
        const discriminant = b * b - 4 * a * c;
        
        if (discriminant >= 0) {
            console.log('[Riemann] No complex roots, skipping Riemann surface');
            return null;
        }

        const realPart = -b / (2 * a);
        const imaginaryPart = Math.sqrt(Math.abs(discriminant)) / (2 * a);

        const gridSize = 60;
        const realRange = 8;
        const imagRange = 8;

        const geometry = new THREE.ParametricGeometry(
            function(u, v, target) {
                const real = (u - 0.5) * realRange;
                const imag = (v - 0.5) * imagRange;

                const z_real = real;
                const z_imag = imag;

                const term1_real = a * (z_real * z_real - z_imag * z_imag) + b * z_real + c;
                const term1_imag = a * (2 * z_real * z_imag) + b * z_imag;

                const x = real;
                const z = imag;
                
                const magnitude = Math.sqrt(term1_real * term1_real + term1_imag * term1_imag);
                const y = Math.log(magnitude + 1) * 0.5;

                target.set(x, y, z);
            },
            gridSize,
            gridSize
        );

        geometry.computeVertexNormals();

        const material = new THREE.MeshPhysicalMaterial({
            color: 0x8b5cf6,
            transparent: true,
            opacity: 0.6,
            transmission: 0.3,
            roughness: 0.1,
            metalness: 0.2,
            clearcoat: 1.0,
            clearcoatRoughness: 0.1,
            reflectivity: 0.8,
            ior: 1.5,
            side: THREE.DoubleSide,
            vertexColors: true
        });

        const colors = [];
        const positions = geometry.attributes.position;
        const maxY = Math.max(...Array.from(positions.array).filter((_, i) => i % 3 === 1));

        for (let i = 0; i < positions.count; i++) {
            const y = positions.getY(i);
            const t = Math.min(1, y / (maxY + 0.1));
            
            const color = new THREE.Color();
            color.setHSL(0.7 + t * 0.2, 0.8, 0.5 + t * 0.2);
            
            colors.push(color.r, color.g, color.b);
        }

        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

        riemannSurface = new THREE.Mesh(geometry, material);
        riemannSurface.position.y = 0;
        riemannSurface.userData.type = 'riemann_surface';

        const edgeGeometry = new THREE.EdgesGeometry(geometry);
        const edgeMaterial = new THREE.LineBasicMaterial({
            color: 0xa78bfa,
            transparent: true,
            opacity: 0.4
        });
        const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
        riemannSurface.add(edges);

        const rootMarker = createComplexRootMarker(realPart, imaginaryPart);
        if (rootMarker) {
            riemannSurface.add(rootMarker);
        }

        return riemannSurface;
    }

    function createComplexRootMarker(realPart, imaginaryPart) {
        const group = new THREE.Group();

        const glowGeometry = new THREE.RingGeometry(0.8, 1.2, 32);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.6,
            side: THREE.DoubleSide
        });
        const glow1 = new THREE.Mesh(glowGeometry, glowMaterial);
        glow1.rotation.x = Math.PI / 2;
        group.add(glow1);

        const glow2 = glow1.clone();
        glow2.rotation.x = Math.PI / 2;
        glow2.position.y = imaginaryPart * 2;
        group.add(glow2);

        const lineGeometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, imaginaryPart * 2, 0)
        ]);
        const lineMaterial = new THREE.LineDashedMaterial({
            color: 0xf59e0b,
            dashSize: 0.2,
            gapSize: 0.1,
            transparent: true,
            opacity: 0.8
        });
        const line = new THREE.Line(lineGeometry, lineMaterial);
        line.computeLineDistances();
        group.add(line);

        const sphereGeometry = new THREE.IcosahedronGeometry(0.3, 1);
        const sphereMaterial = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.5,
            metalness: 0.3,
            roughness: 0.4
        });
        const sphere1 = new THREE.Mesh(sphereGeometry, sphereMaterial);
        sphere1.position.y = 0;
        group.add(sphere1);

        const sphere2 = sphere1.clone();
        sphere2.position.y = imaginaryPart * 2;
        group.add(sphere2);

        group.position.set(realPart, 0, 0);

        return group;
    }

    function showRiemannSurface() {
        if (state.showRiemannSurface) return;

        const discriminant = state.b * state.b - 4 * state.a * state.c;
        
        if (discriminant >= 0) {
            console.log('[Riemann] No complex roots to visualize');
            return false;
        }

        createRiemannSurface();
        
        if (riemannSurface) {
            scene.add(riemannSurface);
            state.showRiemannSurface = true;
            console.log('[Riemann] Riemann surface shown for complex roots');
            return true;
        }

        return false;
    }

    function hideRiemannSurface() {
        if (!state.showRiemannSurface) return;

        if (riemannSurface) {
            scene.remove(riemannSurface);
        }
        state.showRiemannSurface = false;
    }

    function updateRiemannSurface() {
        if (state.showRiemannSurface) {
            hideRiemannSurface();
            showRiemannSurface();
        }
    }

    function createHeatmap() {
        if (heatmapPlane) {
            scene.remove(heatmapPlane);
            if (heatmapPlane.geometry) heatmapPlane.geometry.dispose();
            if (heatmapPlane.material) heatmapPlane.material.dispose();
        }

        const geometry = new THREE.PlaneGeometry(20, 20, 40, 40);
        
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');

        const gradient = ctx.createLinearGradient(0, 0, 256, 0);
        gradient.addColorStop(0, 'rgba(16, 185, 129, 0)');
        gradient.addColorStop(0.3, 'rgba(99, 102, 241, 0.3)');
        gradient.addColorStop(0.6, 'rgba(245, 158, 11, 0.5)');
        gradient.addColorStop(1, 'rgba(239, 68, 68, 0.8)');

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 256, 256);

        heatmapData.forEach(point => {
            const x = ((point.x + 10) / 20) * 256;
            const y = ((10 - point.y) / 20) * 256;
            
            const intensity = point.confusion_density * 2 + point.attention_density;
            
            ctx.beginPath();
            ctx.arc(x, y, 20 * intensity, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(239, 68, 68, ${intensity * 0.3})`;
            ctx.fill();
        });

        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;

        const material = new THREE.MeshStandardMaterial({
            map: texture,
            transparent: true,
            opacity: 0.6,
            side: THREE.DoubleSide
        });

        heatmapPlane = new THREE.Mesh(geometry, material);
        heatmapPlane.rotation.x = -Math.PI / 2;
        heatmapPlane.position.y = 0.01;
        heatmapPlane.userData.type = 'heatmap';

        return heatmapPlane;
    }

    function showHeatmap() {
        if (state.showHeatmap) return;

        createHeatmap();
        
        if (heatmapPlane) {
            scene.add(heatmapPlane);
            state.showHeatmap = true;
        }
    }

    function hideHeatmap() {
        if (!state.showHeatmap) return;

        if (heatmapPlane) {
            scene.remove(heatmapPlane);
        }
        state.showHeatmap = false;
    }

    function addHeatmapPoint(x, y, attention = 0, confusion = 0, duration = 0.1) {
        const existing = heatmapData.find(p => Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.5);
        
        if (existing) {
            existing.attention_density = Math.max(existing.attention_density, attention);
            existing.confusion_density = Math.max(existing.confusion_density, confusion);
            existing.dwell_time += duration;
            existing.interaction_count = (existing.interaction_count || 0) + 1;
        } else {
            heatmapData.push({
                x: x,
                y: y,
                attention_density: attention,
                confusion_density: confusion,
                dwell_time: duration,
                interaction_count: 1
            });
        }

        if (state.showHeatmap) {
            createHeatmap();
        }
    }

    function createHologramOverlay() {
        if (hologramOverlay) {
            scene.remove(hologramOverlay);
            hologramOverlay.children.forEach(child => {
                if (child.geometry) child.geometry.dispose();
                if (child.material) child.material.dispose();
            });
        }

        hologramOverlay = new THREE.Group();
        hologramOverlay.userData.type = 'hologram';

        return hologramOverlay;
    }

    function showRecommendation(recommendation) {
        createHologramOverlay();

        const type = recommendation.recommendation;
        const description = recommendation.description;

        if (type === 'show_riemann_surface') {
            showRiemannSurface();
            createHologramMessage('复数根可视化', '黎曼曲面已显示 - 观察虚轴上的根位置');
        } else if (type === 'highlight_vertex') {
            createHologramMessage('顶点提示', '注意观察抛物线的最高点/最低点');
        } else if (type === 'animate_asymptotic') {
            createHologramMessage('渐近行为', '大系数意味着更陡峭的开口');
        } else if (type === 'step_by_step_guidance') {
            createHologramMessage('分步指导', '先计算判别式，再确定根的类型');
        } else if (type === 'simplify_problem') {
            createHologramMessage('认知减负', '建议从更简单的题目开始练习');
        }

        if (hologramOverlay.children.length > 0) {
            scene.add(hologramOverlay);
        }

        if (callbacks.onRecommendationTriggered) {
            callbacks.onRecommendationTriggered(recommendation);
        }
    }

    function createHologramMessage(title, message) {
        if (!hologramOverlay) createHologramOverlay();

        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(0, 0, 512, 128);

        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 3;
        ctx.strokeRect(2, 2, 508, 124);

        ctx.fillStyle = '#6366f1';
        ctx.font = 'bold 28px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(title, 256, 50);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '20px Arial';
        ctx.fillText(message, 256, 90);

        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;

        const geometry = new THREE.PlaneGeometry(4, 1);
        const material = new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide
        });

        const messageMesh = new THREE.Mesh(geometry, material);
        messageMesh.position.set(0, 4, -2);
        messageMesh.userData.type = 'hologram_message';

        const glowGeometry = new THREE.PlaneGeometry(4.2, 1.2);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: 0x6366f1,
            transparent: true,
            opacity: 0.2,
            side: THREE.DoubleSide
        });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        glow.position.set(0, 4, -2.1);
        messageMesh.add(glow);

        hologramOverlay.add(messageMesh);

        return messageMesh;
    }

    function hideHologram() {
        if (hologramOverlay) {
            scene.remove(hologramOverlay);
        }
    }

    function updateBCIData(data) {
        const attention = data.attention_score !== undefined ? data.attention_score : 0.5;
        const confusion = data.confusion_score !== undefined ? data.confusion_score : 0.0;
        const cognitiveState = data.cognitive_state || 'neutral';

        const prevAttention = state.attentionScore;
        const prevConfusion = state.confusionScore;
        const prevState = state.cognitiveState;

        state.attentionScore = attention;
        state.confusionScore = confusion;
        state.cognitiveState = cognitiveState;

        bciState.attentionHistory.push(attention);
        bciState.confusionHistory.push(confusion);

        if (bciState.attentionHistory.length > bciState.maxHistoryLength) {
            bciState.attentionHistory.shift();
            bciState.confusionHistory.shift();
        }

        if (attention !== prevAttention && callbacks.onAttentionChange) {
            callbacks.onAttentionChange(attention, prevAttention);
        }

        if (confusion !== prevConfusion && callbacks.onConfusionChange) {
            callbacks.onConfusionChange(confusion, prevConfusion);
        }

        if (cognitiveState !== prevState && callbacks.onCognitiveStateChange) {
            callbacks.onCognitiveStateChange(cognitiveState, prevState);
        }

        return {
            attentionChanged: attention !== prevAttention,
            confusionChanged: confusion !== prevConfusion,
            stateChanged: cognitiveState !== prevState
        };
    }

    function getBCIState() {
        return {
            connected: bciState.isConnected,
            deviceType: bciState.deviceType,
            attention: state.attentionScore,
            confusion: state.confusionScore,
            cognitiveState: state.cognitiveState,
            attentionHistory: [...bciState.attentionHistory],
            confusionHistory: [...bciState.confusionHistory]
        };
    }

    function recordInteraction(x, y, interactionType, duration = 0.1, target = null) {
        let attention = 0;
        let confusion = 0;

        switch (interactionType) {
            case 'hover':
                attention = 0.2;
                confusion = 0;
                break;
            case 'click':
            case 'grab':
                attention = 0.4;
                confusion = 0;
                break;
            case 'error':
                attention = 0.3;
                confusion = 0.5;
                break;
            case 'repeat':
            case 'long_hover':
                attention = 0.5;
                confusion = 0.4;
                break;
            case 'dwell':
                attention = 0.1;
                confusion = 0.1;
                break;
        }

        addHeatmapPoint(x, y, attention, confusion, duration);

        if (target === 'complex_roots' || target === 'complex_root') {
            state.confusionScore = Math.min(1, state.confusionScore + 0.1);
        } else if (target === 'vertex') {
            if (interactionType === 'long_hover') {
                state.confusionScore = Math.min(1, state.confusionScore + 0.05);
            }
        }

        return { attention, confusion };
    }

    function animate() {
        animationId = requestAnimationFrame(animate);
        
        state.time += 0.016 * CONFIG.ANIMATION_SPEED;

        if (particleSystem) {
            const positions = particleSystem.geometry.attributes.position;
            for (let i = 0; i < positions.count; i++) {
                const i3 = i * 3;
                const x = positions.getX(i3);
                const z = positions.getZ(i3);
                
                const angle = Math.atan2(z, x) + 0.002;
                const radius = Math.sqrt(x * x + z * z);
                
                positions.setX(i3, Math.cos(angle) * radius);
                positions.setZ(i3, Math.sin(angle) * radius);
            }
            positions.needsUpdate = true;
            particleSystem.rotation.y = state.time * 0.1;
        }

        if (vertexMarker) {
            const vertexX = -state.b / (2 * state.a);
            const vertexY = (state.a * vertexX * vertexX + state.b * vertexX + state.c) * CONFIG.Y_SCALE;
            vertexMarker.position.set(vertexX, vertexY, 0);
            
            const pulseScale = 1 + Math.sin(state.time * 3) * 0.1;
            vertexMarker.scale.set(pulseScale, pulseScale, pulseScale);
            
            if (vertexMarker.children.length > 0) {
                vertexMarker.children[0].rotation.z = state.time * 2;
            }
        }

        if (parabolaMesh) {
            parabolaMesh.position.z = Math.sin(state.time) * 0.1;
        }

        if (riemannSurface && state.showRiemannSurface) {
            riemannSurface.rotation.y += 0.005;
            
            const pulseScale = 1 + Math.sin(state.time * 0.8) * 0.05;
            riemannSurface.scale.set(pulseScale, pulseScale, pulseScale);

            if (riemannSurface.material) {
                riemannSurface.material.opacity = 0.5 + Math.sin(state.time * 1.2) * 0.1;
            }
        }

        if (hologramOverlay && hologramOverlay.children.length > 0) {
            hologramOverlay.rotation.y += 0.002;
            
            hologramOverlay.children.forEach(child => {
                if (child.userData.type === 'hologram_message') {
                    const pulseOpacity = 0.8 + Math.sin(state.time * 2) * 0.2;
                    if (child.material) {
                        child.material.opacity = pulseOpacity;
                    }
                }
            });
        }

        if (xrSession) {
            updateXRControllers();
        }

        renderer.render(scene, camera);
    }

    async function startXR(mode = 'immersive-vr') {
        if (!navigator.xr) {
            console.warn('WebXR not supported');
            return false;
        }

        try {
            xrSession = await navigator.xr.requestSession(mode, {
                requiredFeatures: ['local-floor', 'hand-tracking'],
                optionalFeatures: ['hit-test', 'dom-overlay']
            });

            xrReferenceSpace = await xrSession.requestReferenceSpace('local-floor');

            if (mode === 'immersive-ar') {
                state.isAR = true;
                scene.background = null;
            }
            state.isVR = mode === 'immersive-vr';

            renderer.xr.enabled = true;
            renderer.xr.setReferenceSpace(xrReferenceSpace);
            renderer.xr.setSession(xrSession);

            xrSession.addEventListener('inputsourceschange', onInputSourcesChange);
            xrSession.addEventListener('select', onXRSelect);
            xrSession.addEventListener('selectstart', onXRSelectStart);
            xrSession.addEventListener('selectend', onXRSelectEnd);

            console.log(`XR ${mode} session started`);
            return true;
        } catch (error) {
            console.error('Failed to start XR session:', error);
            return false;
        }
    }

    function onInputSourcesChange(event) {
        xrState.inputSources = event.session.inputSources;
        updateXRControllers();
    }

    function updateXRControllers() {
        for (const inputSource of xrState.inputSources) {
            if (inputSource.gripSpace) {
                let controller = xrState.controllers.find(c => c.inputSource === inputSource);
                if (!controller) {
                    controller = createXRController(inputSource);
                    xrState.controllers.push(controller);
                    scene.add(controller.mesh);
                }

                const gripPose = renderer.xr.getFrame().getPose(inputSource.gripSpace, xrReferenceSpace);
                if (gripPose) {
                    controller.mesh.position.copy(gripPose.transform.position);
                    controller.mesh.quaternion.copy(gripPose.transform.orientation);
                }

                if (inputSource.gamepad) {
                    const triggerValue = inputSource.gamepad.buttons[0]?.value || 0;
                    controller.triggerValue = triggerValue;
                    controller.gripValue = inputSource.gamepad.buttons[1]?.value || 0;

                    if (triggerValue > 0.8 && !controller.isSelecting) {
                        controller.isSelecting = true;
                        checkXRRaycast(controller);
                    } else if (triggerValue < 0.2 && controller.isSelecting) {
                        controller.isSelecting = false;
                        if (xrState.selectedObject && callbacks.onGrabEnd) {
                            callbacks.onGrabEnd();
                        }
                        xrState.selectedObject = null;
                    }

                    if (controller.isSelecting && xrState.selectedObject) {
                        moveSelectedWithController(controller);
                    }
                }
            }
        }
    }

    function createXRController(inputSource) {
        const controllerGroup = new THREE.Group();
        
        const handleGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.15, 16);
        const handleMaterial = new THREE.MeshStandardMaterial({
            color: 0x6366f1,
            emissive: 0x6366f1,
            emissiveIntensity: 0.3
        });
        const handle = new THREE.Mesh(handleGeometry, handleMaterial);
        handle.rotation.x = Math.PI / 2;
        controllerGroup.add(handle);

        const tipGeometry = new THREE.SphereGeometry(0.015, 16, 16);
        const tipMaterial = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.5
        });
        const tip = new THREE.Mesh(tipGeometry, tipMaterial);
        tip.position.z = -0.15;
        controllerGroup.add(tip);

        const lineGeometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 0, -5)
        ]);
        const lineMaterial = new THREE.LineBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.5
        });
        const rayLine = new THREE.Line(lineGeometry, lineMaterial);
        controllerGroup.add(rayLine);

        return {
            inputSource: inputSource,
            mesh: controllerGroup,
            triggerValue: 0,
            gripValue: 0,
            isSelecting: false,
            isPinching: false
        };
    }

    function checkXRRaycast(controller) {
        const tempMatrix = new THREE.Matrix4();
        tempMatrix.identity().extractRotation(controller.mesh.matrixWorld);

        const raycaster = new THREE.Raycaster();
        raycaster.ray.origin.setFromMatrixPosition(controller.mesh.matrixWorld);
        raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);

        const targets = [
            parabolaMesh,
            vertexMarker,
            ...rootMarkers,
            ...userRootMarkers
        ].filter(Boolean);

        const intersects = raycaster.intersectObjects(targets, true);

        if (intersects.length > 0) {
            let object = intersects[0].object;
            while (object.parent && object.userData.type === undefined) {
                object = object.parent;
            }

            if (object.userData.draggable) {
                xrState.selectedObject = object;
                xrState.grabStartPosition.copy(intersects[0].point);
                
                if (object.userData.type === 'vertex') {
                    xrState.grabStartCoefficients = { a: state.a, b: state.b, c: state.c };
                }

                if (callbacks.onGrabStart) {
                    callbacks.onGrabStart(object.userData.type);
                }

                triggerHapticFeedback(controller.inputSource, 0.5, 100);
            }
        }
    }

    function moveSelectedWithController(controller) {
        if (!xrState.selectedObject) return;

        const tempMatrix = new THREE.Matrix4();
        tempMatrix.identity().extractRotation(controller.mesh.matrixWorld);

        const raycaster = new THREE.Raycaster();
        raycaster.ray.origin.setFromMatrixPosition(controller.mesh.matrixWorld);
        raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);

        const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
        const intersectionPoint = new THREE.Vector3();
        raycaster.ray.intersectPlane(plane, intersectionPoint);

        if (intersectionPoint) {
            if (xrState.selectedObject === vertexMarker || 
                xrState.selectedObject === parabolaMesh) {
                const dx = intersectionPoint.x - xrState.grabStartPosition.x;
                const dy = intersectionPoint.y - xrState.grabStartPosition.y;

                const newA = Math.max(0.1, xrState.grabStartCoefficients.a + dy * 0.5);
                const newB = xrState.grabStartCoefficients.b - dx * 1.0;

                setCoefficients(newA, newB, state.c);
                
                if (callbacks.onCoefficientsChange) {
                    callbacks.onCoefficientsChange({ a: state.a, b: state.b, c: state.c });
                }

                triggerHapticFeedback(controller.inputSource, 0.1, 10);
            }
        }
    }

    function triggerHapticFeedback(inputSource, intensity, duration) {
        if (!CONFIG.HAPTIC_FEEDBACK || !inputSource?.gamepad?.hapticActuators?.[0]) return;

        const actuator = inputSource.gamepad.hapticActuators[0];
        actuator.pulse(intensity, duration);
    }

    function onXRSelect(event) {
        console.log('XR select event');
    }

    function onXRSelectStart(event) {
        console.log('XR select start');
    }

    function onXRSelectEnd(event) {
        console.log('XR select end');
    }

    async function endXR() {
        if (xrSession) {
            await xrSession.end();
            xrSession = null;
            xrReferenceSpace = null;
            state.isVR = false;
            state.isAR = false;
            renderer.xr.enabled = false;

            xrState.controllers.forEach(c => {
                scene.remove(c.mesh);
            });
            xrState.controllers = [];
            xrState.inputSources = [];
        }
    }

    function setCoefficients(a, b, c) {
        state.a = a;
        state.b = b;
        state.c = c;
        state.realRoots = calculateRoots();
        updateParabolaMesh();
        updateRootMarkers();
    }

    function calculateRoots() {
        const discriminant = state.b * state.b - 4 * state.a * state.c;
        if (discriminant > 0) {
            const x1 = (-state.b + Math.sqrt(discriminant)) / (2 * state.a);
            const x2 = (-state.b - Math.sqrt(discriminant)) / (2 * state.a);
            return [x1, x2];
        } else if (Math.abs(discriminant) < 0.0001) {
            const x = -state.b / (2 * state.a);
            return [x];
        }
        return [];
    }

    function setView(xMin, xMax, yMin, yMax) {
        state.xMin = xMin;
        state.xMax = xMax;
        state.yMin = yMin;
        state.yMax = yMax;
        updateParabolaMesh();
    }

    function setUserRoots(roots) {
        state.userRoots = roots.map(r => r === null ? null : parseFloat(r));
        updateUserRootMarkers();
    }

    function setRealRoots(roots) {
        state.realRoots = roots.map(r => parseFloat(r));
        updateRootMarkers();
    }

    function updateRootMarkers() {
        rootMarkers.forEach(marker => {
            scene.remove(marker);
            if (marker.geometry) marker.geometry.dispose();
            if (marker.material) marker.material.dispose();
        });
        rootMarkers = [];

        state.realRoots.forEach((root, index) => {
            const rootGeometry = new THREE.IcosahedronGeometry(0.25, 1);
            const rootMaterial = new THREE.MeshStandardMaterial({
                color: 0x10b981,
                emissive: 0x10b981,
                emissiveIntensity: 0.4,
                metalness: 0.2,
                roughness: 0.5
            });
            const rootMarker = new THREE.Mesh(rootGeometry, rootMaterial);
            
            const y = (state.a * root * root + state.b * root + state.c) * CONFIG.Y_SCALE;
            rootMarker.position.set(root, 0, 0);
            rootMarker.userData.type = 'root';
            rootMarker.userData.index = index;
            rootMarker.userData.draggable = false;
            
            const ringGeometry = new THREE.RingGeometry(0.3, 0.35, 32);
            const ringMaterial = new THREE.MeshBasicMaterial({
                color: 0x10b981,
                transparent: true,
                opacity: 0.6,
                side: THREE.DoubleSide
            });
            const ring = new THREE.Mesh(ringGeometry, ringMaterial);
            ring.rotation.x = Math.PI / 2;
            rootMarker.add(ring);

            scene.add(rootMarker);
            rootMarkers.push(rootMarker);
        });
    }

    function updateUserRootMarkers() {
        userRootMarkers.forEach(marker => {
            scene.remove(marker);
            if (marker.geometry) marker.geometry.dispose();
            if (marker.material) marker.material.dispose();
        });
        userRootMarkers = [];

        state.userRoots.forEach((root, index) => {
            if (root === null || isNaN(root)) return;

            const userRootGeometry = new THREE.ConeGeometry(0.2, 0.4, 4);
            const userRootMaterial = new THREE.MeshStandardMaterial({
                color: 0xf59e0b,
                emissive: 0xf59e0b,
                emissiveIntensity: 0.4,
                metalness: 0.3,
                roughness: 0.4
            });
            const userRootMarker = new THREE.Mesh(userRootGeometry, userRootMaterial);
            
            userRootMarker.position.set(root, 0, 0);
            userRootMarker.rotation.x = -Math.PI / 2;
            userRootMarker.userData.type = 'user_root';
            userRootMarker.userData.index = index;
            userRootMarker.userData.draggable = true;

            const haloGeometry = new THREE.RingGeometry(0.3, 0.4, 32);
            const haloMaterial = new THREE.MeshBasicMaterial({
                color: 0xf59e0b,
                transparent: true,
                opacity: 0.5,
                side: THREE.DoubleSide
            });
            const halo = new THREE.Mesh(haloGeometry, haloMaterial);
            halo.rotation.x = Math.PI / 2;
            userRootMarker.add(halo);

            scene.add(userRootMarker);
            userRootMarkers.push(userRootMarker);
        });
    }

    function getState() {
        return {
            a: state.a,
            b: state.b,
            c: state.c,
            xMin: state.xMin,
            xMax: state.xMax,
            yMin: state.yMin,
            yMax: state.yMax,
            realRoots: [...state.realRoots],
            userRoots: [...state.userRoots],
            isVR: state.isVR,
            isAR: state.isAR
        };
    }

    function setCallback(name, callback) {
        if (callbacks.hasOwnProperty(name)) {
            callbacks[name] = callback;
        }
    }

    function destroy() {
        if (animationId) {
            cancelAnimationFrame(animationId);
        }
        if (renderer) {
            renderer.dispose();
            if (container && renderer.domElement) {
                container.removeChild(renderer.domElement);
            }
        }
        window.removeEventListener('resize', onResize);
        endXR();
    }

    function getCognitiveState() {
        return {
            cognitiveState: state.cognitiveState,
            attentionScore: state.attentionScore,
            confusionScore: state.confusionScore,
            showRiemannSurface: state.showRiemannSurface,
            showHeatmap: state.showHeatmap
        };
    }

    return {
        init: init,
        setCoefficients: setCoefficients,
        setView: setView,
        setUserRoots: setUserRoots,
        setRealRoots: setRealRoots,
        getState: getState,
        getCognitiveState: getCognitiveState,
        setCallback: setCallback,
        startXR: startXR,
        endXR: endXR,
        updateBCIData: updateBCIData,
        getBCIState: getBCIState,
        recordInteraction: recordInteraction,
        showRiemannSurface: showRiemannSurface,
        hideRiemannSurface: hideRiemannSurface,
        updateRiemannSurface: updateRiemannSurface,
        showHeatmap: showHeatmap,
        hideHeatmap: hideHeatmap,
        addHeatmapPoint: addHeatmapPoint,
        showRecommendation: showRecommendation,
        hideHologram: hideHologram,
        destroy: destroy
    };

})();
