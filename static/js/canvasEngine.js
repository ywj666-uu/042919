const CanvasEngine = (function() {
    'use strict';

    const CONFIG = {
        GRID_COLOR: 'rgba(71, 85, 105, 0.3)',
        AXIS_COLOR: '#94a3b8',
        AXIS_WIDTH: 2,
        PARABOLA_COLOR: '#6366f1',
        PARABOLA_WIDTH: 3,
        PARABOLA_FILL: 'rgba(99, 102, 241, 0.1)',
        ROOT_COLOR: '#10b981',
        ROOT_RADIUS: 8,
        USER_ROOT_COLOR: '#f59e0b',
        USER_ROOT_RADIUS: 10,
        VERTEX_COLOR: '#ec4899',
        VERTEX_RADIUS: 6,
        Y_INTERCEPT_COLOR: '#8b5cf6',
        Y_INTERCEPT_RADIUS: 5,
        DRAG_HANDLE_SIZE: 14,
        DRAG_HANDLE_COLOR: '#ef4444',
        TICK_LENGTH: 6,
        TICK_LABEL_COLOR: '#94a3b8',
        TICK_LABEL_SIZE: 12,
        ANIMATION_DURATION: 300,
        HOVER_THRESHOLD: 10,
        SNAP_THRESHOLD: 0.05
    };

    let canvas = null;
    let ctx = null;
    let container = null;
    let width = 0;
    let height = 0;
    let animationFrame = null;
    let resizeObserver = null;

    let state = {
        a: 1, b: 0, c: 0,
        xMin: -10, xMax: 10,
        yMin: -10, yMax: 10,
        padding: 40,
        realRoots: [],
        userRoots: [],
        showUserMarkers: true,
        showVertex: true,
        showYIntercept: true,
        showGrid: true,
        showTickLabels: true,
        viewMode: 'standard',
        logScaleFactor: 1.0,
        precomputedPoints: null,
        vertexY: null,
        isLargeCoefficient: false,
        difficultyInfo: null
    };

    let interaction = {
        isDragging: false,
        dragTarget: null,
        dragStartX: 0,
        dragStartY: 0,
        dragStartA: 1,
        dragStartB: 0,
        dragStartC: 0,
        hoverTarget: null,
        hoverX: 0,
        hoverY: 0,
        isPanning: false,
        panStartX: 0,
        panStartY: 0,
        panStartXMin: 0,
        panStartXMax: 0,
        panStartYMin: 0,
        panStartYMax: 0,
        pinchStartDistance: 0,
        pinchStartXRange: 0,
        pinchStartYRange: 0,
        lastTouch1: null,
        lastTouch2: null
    };

    let callbacks = {
        onCoefficientsChange: null,
        onUserRootsChange: null,
        onDragStart: null,
        onDragEnd: null,
        onClick: null
    };

    function init(canvasElement) {
        canvas = canvasElement;
        ctx = canvas.getContext('2d');
        container = canvas.parentElement;

        setupResizeObserver();
        setupEventListeners();
        resize();
        render();
    }

    function setupResizeObserver() {
        if (window.ResizeObserver) {
            resizeObserver = new ResizeObserver(entries => {
                for (let entry of entries) {
                    resize();
                }
            });
            resizeObserver.observe(container);
        }
    }

    function resize() {
        const rect = container.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        
        width = rect.width;
        height = rect.height;
        
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        
        ctx.scale(dpr, dpr);
        
        render();
    }

    function setupEventListeners() {
        canvas.addEventListener('mousedown', handleMouseDown);
        canvas.addEventListener('mousemove', handleMouseMove);
        canvas.addEventListener('mouseup', handleMouseUp);
        canvas.addEventListener('mouseleave', handleMouseUp);
        canvas.addEventListener('wheel', handleWheel);
        canvas.addEventListener('dblclick', handleDoubleClick);
        canvas.addEventListener('contextmenu', handleContextMenu);

        canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
        canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
        canvas.addEventListener('touchend', handleTouchEnd);
        canvas.addEventListener('touchcancel', handleTouchEnd);
    }

    function toCanvasX(dataX) {
        const dataRange = state.xMax - state.xMin;
        return state.padding + ((dataX - state.xMin) / dataRange) * (width - 2 * state.padding);
    }

    function toCanvasY(dataY) {
        const dataRange = state.yMax - state.yMin;
        return height - state.padding - ((dataY - state.yMin) / dataRange) * (height - 2 * state.padding);
    }

    function toDataX(canvasX) {
        const dataRange = state.xMax - state.xMin;
        return state.xMin + ((canvasX - state.padding) / (width - 2 * state.padding)) * dataRange;
    }

    function toDataY(canvasY) {
        const dataRange = state.yMax - state.yMin;
        return state.yMin + ((height - state.padding - canvasY) / (height - 2 * state.padding)) * dataRange;
    }

    function calculateVertex() {
        const x = -state.b / (2 * state.a);
        const y = state.a * x * x + state.b * x + state.c;
        return { x, y };
    }

    function calculateRoots() {
        const discriminant = state.b * state.b - 4 * state.a * state.c;
        if (discriminant > 0) {
            const x1 = (-state.b + Math.sqrt(discriminant)) / (2 * state.a);
            const x2 = (-state.b - Math.sqrt(discriminant)) / (2 * state.a);
            return [x1, x2];
        } else if (discriminant === 0) {
            const x = -state.b / (2 * state.a);
            return [x];
        }
        return [];
    }

    function calculateYIntercept() {
        return { x: 0, y: state.c };
    }

    function getAllInteractivePoints() {
        const points = [];
        
        const vertex = calculateVertex();
        points.push({
            type: 'vertex',
            x: vertex.x,
            y: vertex.y,
            canvasX: toCanvasX(vertex.x),
            canvasY: toCanvasY(vertex.y),
            radius: CONFIG.VERTEX_RADIUS + 4,
            label: '顶点',
            color: CONFIG.VERTEX_COLOR
        });

        const yIntercept = calculateYIntercept();
        points.push({
            type: 'y_intercept',
            x: yIntercept.x,
            y: yIntercept.y,
            canvasX: toCanvasX(yIntercept.x),
            canvasY: toCanvasY(yIntercept.y),
            radius: CONFIG.Y_INTERCEPT_RADIUS + 4,
            label: 'Y轴截距',
            color: CONFIG.Y_INTERCEPT_COLOR
        });

        state.realRoots.forEach((root, index) => {
            points.push({
                type: 'root',
                index: index,
                x: root,
                y: 0,
                canvasX: toCanvasX(root),
                canvasY: toCanvasY(0),
                radius: CONFIG.ROOT_RADIUS + 2,
                label: `根 x${index + 1}`,
                color: CONFIG.ROOT_COLOR
            });
        });

        state.userRoots.forEach((root, index) => {
            if (root !== null && !isNaN(root)) {
                points.push({
                    type: 'user_root',
                    index: index,
                    x: root,
                    y: 0,
                    canvasX: toCanvasX(root),
                    canvasY: toCanvasY(0),
                    radius: CONFIG.USER_ROOT_RADIUS + 2,
                    label: `您的答案 x${index + 1}`,
                    color: CONFIG.USER_ROOT_COLOR
                });
            }
        });

        const aHandle = getAHandlePosition();
        points.push({
            type: 'a_handle',
            x: aHandle.x,
            y: aHandle.y,
            canvasX: toCanvasX(aHandle.x),
            canvasY: toCanvasY(aHandle.y),
            radius: CONFIG.DRAG_HANDLE_SIZE,
            label: '调整开口 (a)',
            color: CONFIG.DRAG_HANDLE_COLOR,
            draggable: true
        });

        return points;
    }

    function getAHandlePosition() {
        const centerX = (state.xMin + state.xMax) / 2;
        const yAtCenter = state.a * centerX * centerX + state.b * centerX + state.c;
        return {
            x: centerX + (state.xMax - state.xMin) * 0.15,
            y: yAtCenter + (state.yMax - state.yMin) * 0.1
        };
    }

    function findNearestPoint(canvasX, canvasY, threshold = CONFIG.HOVER_THRESHOLD) {
        const points = getAllInteractivePoints();
        let nearest = null;
        let minDist = Infinity;

        for (const point of points) {
            const dx = canvasX - point.canvasX;
            const dy = canvasY - point.canvasY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const effectiveThreshold = point.radius + threshold;

            if (dist < effectiveThreshold && dist < minDist) {
                minDist = dist;
                nearest = point;
            }
        }

        return nearest;
    }

    function handleMouseDown(e) {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const nearestPoint = findNearestPoint(x, y);

        if (nearestPoint && nearestPoint.draggable) {
            startDrag(nearestPoint, x, y);
        } else if (e.button === 2 || (e.button === 0 && e.altKey)) {
            startPan(x, y);
        } else if (nearestPoint && nearestPoint.type === 'user_root') {
            startDrag(nearestPoint, x, y);
        }
    }

    function handleMouseMove(e) {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (interaction.isDragging && interaction.dragTarget) {
            handleDrag(x, y);
        } else if (interaction.isPanning) {
            handlePan(x, y);
        } else {
            const nearestPoint = findNearestPoint(x, y);
            updateHover(nearestPoint, x, y);
        }
    }

    function handleMouseUp(e) {
        if (interaction.isDragging) {
            endDrag();
        }
        if (interaction.isPanning) {
            endPan();
        }
    }

    function handleWheel(e) {
        e.preventDefault();
        
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const dataX = toDataX(x);
        const dataY = toDataY(y);
        
        const delta = e.deltaY > 0 ? 1.1 : 0.9;
        
        const xRange = state.xMax - state.xMin;
        const yRange = state.yMax - state.yMin;
        
        const newXRange = xRange * delta;
        const newYRange = yRange * delta;
        
        const xRatio = (dataX - state.xMin) / xRange;
        const yRatio = (dataY - state.yMin) / yRange;
        
        state.xMin = dataX - newXRange * xRatio;
        state.xMax = dataX + newXRange * (1 - xRatio);
        state.yMin = dataY - newYRange * yRatio;
        state.yMax = dataY + newYRange * (1 - yRatio);
        
        render();
    }

    function handleDoubleClick(e) {
        e.preventDefault();
        recalculateOptimalView();
        render();
    }

    function handleContextMenu(e) {
        e.preventDefault();
    }

    function handleTouchStart(e) {
        e.preventDefault();
        const touches = e.touches;

        if (touches.length === 1) {
            const touch = touches[0];
            const rect = canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;

            const nearestPoint = findNearestPoint(x, y);

            if (nearestPoint && (nearestPoint.draggable || nearestPoint.type === 'user_root')) {
                startDrag(nearestPoint, x, y);
            } else {
                startPan(x, y);
            }
        } else if (touches.length === 2) {
            const touch1 = touches[0];
            const touch2 = touches[1];
            const dist = getTouchDistance(touch1, touch2);

            interaction.pinchStartDistance = dist;
            interaction.pinchStartXRange = state.xMax - state.xMin;
            interaction.pinchStartYRange = state.yMax - state.yMin;
            interaction.lastTouch1 = touch1;
            interaction.lastTouch2 = touch2;

            if (interaction.isDragging) {
                endDrag();
            }
            if (interaction.isPanning) {
                endPan();
            }
        }
    }

    function handleTouchMove(e) {
        e.preventDefault();
        const touches = e.touches;

        if (touches.length === 1 && interaction.isDragging) {
            const touch = touches[0];
            const rect = canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;
            handleDrag(x, y);
        } else if (touches.length === 1 && interaction.isPanning) {
            const touch = touches[0];
            const rect = canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;
            handlePan(x, y);
        } else if (touches.length === 2) {
            const touch1 = touches[0];
            const touch2 = touches[1];
            const currentDist = getTouchDistance(touch1, touch2);

            if (interaction.pinchStartDistance > 0) {
                const scale = currentDist / interaction.pinchStartDistance;
                
                const centerX = (touch1.clientX + touch2.clientX) / 2;
                const centerY = (touch1.clientY + touch2.clientY) / 2;
                const rect = canvas.getBoundingClientRect();
                const dataX = toDataX(centerX - rect.left);
                const dataY = toDataY(centerY - rect.top);

                const newXRange = interaction.pinchStartXRange / scale;
                const newYRange = interaction.pinchStartYRange / scale;

                const xRatio = (dataX - state.xMin) / (state.xMax - state.xMin);
                const yRatio = (dataY - state.yMin) / (state.yMax - state.yMin);

                state.xMin = dataX - newXRange * xRatio;
                state.xMax = dataX + newXRange * (1 - xRatio);
                state.yMin = dataY - newYRange * yRatio;
                state.yMax = dataY + newYRange * (1 - yRatio);
            }

            if (interaction.lastTouch1 && interaction.lastTouch2) {
                const oldCenterX = (interaction.lastTouch1.clientX + interaction.lastTouch2.clientX) / 2;
                const oldCenterY = (interaction.lastTouch1.clientY + interaction.lastTouch2.clientY) / 2;
                const newCenterX = (touch1.clientX + touch2.clientX) / 2;
                const newCenterY = (touch1.clientY + touch2.clientY) / 2;

                const dx = newCenterX - oldCenterX;
                const dy = newCenterY - oldCenterY;

                const dataDx = (dx / (width - 2 * state.padding)) * (state.xMax - state.xMin);
                const dataDy = (dy / (height - 2 * state.padding)) * (state.yMax - state.yMin);

                state.xMin -= dataDx;
                state.xMax -= dataDx;
                state.yMin += dataDy;
                state.yMax += dataDy;
            }

            interaction.lastTouch1 = touch1;
            interaction.lastTouch2 = touch2;

            render();
        }
    }

    function handleTouchEnd(e) {
        if (e.touches.length === 0) {
            if (interaction.isDragging) {
                endDrag();
            }
            if (interaction.isPanning) {
                endPan();
            }
            interaction.pinchStartDistance = 0;
            interaction.lastTouch1 = null;
            interaction.lastTouch2 = null;
        }
    }

    function getTouchDistance(touch1, touch2) {
        const dx = touch1.clientX - touch2.clientX;
        const dy = touch1.clientY - touch2.clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function startDrag(target, x, y) {
        interaction.isDragging = true;
        interaction.dragTarget = target;
        interaction.dragStartX = x;
        interaction.dragStartY = y;
        interaction.dragStartA = state.a;
        interaction.dragStartB = state.b;
        interaction.dragStartC = state.c;

        if (callbacks.onDragStart) {
            callbacks.onDragStart(target);
        }

        canvas.style.cursor = 'grabbing';
        render();
    }

    function handleDrag(x, y) {
        if (!interaction.dragTarget) return;

        const target = interaction.dragTarget;
        const dxCanvas = x - interaction.dragStartX;
        const dyCanvas = y - interaction.dragStartY;

        if (target.type === 'a_handle') {
            const dataRange = state.xMax - state.xMin;
            const dataDx = (dxCanvas / (width - 2 * state.padding)) * dataRange;
            
            let newA = interaction.dragStartA + dataDx * 0.1;
            
            if (Math.abs(newA) < 0.1) {
                newA = newA >= 0 ? 0.1 : -0.1;
            }
            
            state.a = newA;
        } else if (target.type === 'user_root') {
            const dataX = toDataX(x);
            
            if (target.index === 0) {
                state.userRoots[0] = snapToValue(dataX, state.realRoots);
            } else if (target.index === 1) {
                state.userRoots[1] = snapToValue(dataX, state.realRoots);
            }

            if (callbacks.onUserRootsChange) {
                callbacks.onUserRootsChange(state.userRoots);
            }
        }

        if (callbacks.onCoefficientsChange) {
            callbacks.onCoefficientsChange({
                a: state.a,
                b: state.b,
                c: state.c
            });
        }

        render();
    }

    function snapToValue(value, targets) {
        for (const target of targets) {
            if (Math.abs(value - target) < CONFIG.SNAP_THRESHOLD) {
                return target;
            }
        }
        return value;
    }

    function endDrag() {
        interaction.isDragging = false;
        interaction.dragTarget = null;
        canvas.style.cursor = interaction.hoverTarget ? 'pointer' : 'default';

        if (callbacks.onDragEnd) {
            callbacks.onDragEnd();
        }

        render();
    }

    function startPan(x, y) {
        interaction.isPanning = true;
        interaction.panStartX = x;
        interaction.panStartY = y;
        interaction.panStartXMin = state.xMin;
        interaction.panStartXMax = state.xMax;
        interaction.panStartYMin = state.yMin;
        interaction.panStartYMax = state.yMax;

        canvas.style.cursor = 'move';
    }

    function handlePan(x, y) {
        const dxCanvas = x - interaction.panStartX;
        const dyCanvas = y - interaction.panStartY;

        const xRange = interaction.panStartXMax - interaction.panStartXMin;
        const yRange = interaction.panStartYMax - interaction.panStartYMin;

        const dataDx = (dxCanvas / (width - 2 * state.padding)) * xRange;
        const dataDy = (dyCanvas / (height - 2 * state.padding)) * yRange;

        state.xMin = interaction.panStartXMin - dataDx;
        state.xMax = interaction.panStartXMax - dataDx;
        state.yMin = interaction.panStartYMin + dataDy;
        state.yMax = interaction.panStartYMax + dataDy;

        render();
    }

    function endPan() {
        interaction.isPanning = false;
        canvas.style.cursor = interaction.hoverTarget ? 'pointer' : 'default';
    }

    function updateHover(point, x, y) {
        interaction.hoverTarget = point;
        interaction.hoverX = x;
        interaction.hoverY = y;

        if (point && (point.draggable || point.type === 'user_root')) {
            canvas.style.cursor = 'pointer';
        } else {
            canvas.style.cursor = 'default';
        }

        render();
    }

    function recalculateOptimalView() {
        if (state.a === 0) return;

        const criticalPoints = [];
        
        const roots = calculateRoots();
        for (const r of roots) {
            criticalPoints.push({ x: r, y: 0 });
        }
        
        const vertex = calculateVertex();
        criticalPoints.push(vertex);
        
        criticalPoints.push({ x: 0, y: state.c });

        let xMin = Infinity, xMax = -Infinity;
        let yMin = Infinity, yMax = -Infinity;

        for (const p of criticalPoints) {
            xMin = Math.min(xMin, p.x);
            xMax = Math.max(xMax, p.x);
            yMin = Math.min(yMin, p.y);
            yMax = Math.max(yMax, p.y);
        }

        const sampleX = [xMin - 5, xMax + 5];
        for (const x of sampleX) {
            const y = state.a * x * x + state.b * x + state.c;
            yMin = Math.min(yMin, y);
            yMax = Math.max(yMax, y);
        }

        const xRange = xMax - xMin;
        const yRange = yMax - yMin;
        const maxRange = Math.max(xRange, yRange, 4);
        const padding = maxRange * 0.3;

        const centerX = (xMin + xMax) / 2;
        const centerY = (yMin + yMax) / 2;
        const halfRange = maxRange / 2 + padding;

        state.xMin = centerX - halfRange;
        state.xMax = centerX + halfRange;
        state.yMin = centerY - halfRange;
        state.yMax = centerY + halfRange;
    }

    function render() {
        if (!ctx) return;

        ctx.clearRect(0, 0, width, height);

        if (state.showGrid) {
            drawGrid();
        }

        drawAxes();

        drawParabola();

        if (state.showTickLabels) {
            drawTickLabels();
        }

        if (state.showVertex) {
            drawVertex();
        }

        if (state.showYIntercept) {
            drawYIntercept();
        }

        drawRealRoots();

        if (state.showUserMarkers) {
            drawUserRoots();
        }

        drawDragHandle();

        if (interaction.hoverTarget && !interaction.isDragging) {
            drawHoverIndicator();
            drawTooltip();
        }
    }

    function drawGrid() {
        ctx.save();
        ctx.strokeStyle = CONFIG.GRID_COLOR;
        ctx.lineWidth = 1;

        const xStep = calculateNiceStep(state.xMax - state.xMin);
        const yStep = calculateNiceStep(state.yMax - state.yMin);

        for (let x = Math.ceil(state.xMin / xStep) * xStep; x <= state.xMax; x += xStep) {
            const canvasX = toCanvasX(x);
            ctx.beginPath();
            ctx.moveTo(canvasX, state.padding);
            ctx.lineTo(canvasX, height - state.padding);
            ctx.stroke();
        }

        for (let y = Math.ceil(state.yMin / yStep) * yStep; y <= state.yMax; y += yStep) {
            const canvasY = toCanvasY(y);
            ctx.beginPath();
            ctx.moveTo(state.padding, canvasY);
            ctx.lineTo(width - state.padding, canvasY);
            ctx.stroke();
        }

        ctx.restore();
    }

    function calculateNiceStep(range) {
        const targetSteps = 8;
        const roughStep = range / targetSteps;
        const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
        const normalized = roughStep / magnitude;

        let niceStep;
        if (normalized <= 1) {
            niceStep = 1;
        } else if (normalized <= 2) {
            niceStep = 2;
        } else if (normalized <= 5) {
            niceStep = 5;
        } else {
            niceStep = 10;
        }

        return niceStep * magnitude;
    }

    function drawAxes() {
        ctx.save();
        ctx.strokeStyle = CONFIG.AXIS_COLOR;
        ctx.lineWidth = CONFIG.AXIS_WIDTH;

        const yAxisX = toCanvasX(0);
        if (yAxisX >= state.padding && yAxisX <= width - state.padding) {
            ctx.beginPath();
            ctx.moveTo(yAxisX, state.padding);
            ctx.lineTo(yAxisX, height - state.padding);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(yAxisX, state.padding);
            ctx.lineTo(yAxisX - 8, state.padding + 15);
            ctx.lineTo(yAxisX + 8, state.padding + 15);
            ctx.closePath();
            ctx.fillStyle = CONFIG.AXIS_COLOR;
            ctx.fill();
        }

        const xAxisY = toCanvasY(0);
        if (xAxisY >= state.padding && xAxisY <= height - state.padding) {
            ctx.beginPath();
            ctx.moveTo(state.padding, xAxisY);
            ctx.lineTo(width - state.padding, xAxisY);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(width - state.padding, xAxisY);
            ctx.lineTo(width - state.padding - 15, xAxisY - 8);
            ctx.lineTo(width - state.padding - 15, xAxisY + 8);
            ctx.closePath();
            ctx.fillStyle = CONFIG.AXIS_COLOR;
            ctx.fill();
        }

        ctx.restore();
    }

    function drawTickLabels() {
        ctx.save();
        ctx.fillStyle = CONFIG.TICK_LABEL_COLOR;
        ctx.font = `${CONFIG.TICK_LABEL_SIZE}px ${getComputedStyle(document.body).fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        const xStep = calculateNiceStep(state.xMax - state.xMin);
        const yStep = calculateNiceStep(state.yMax - state.yMin);

        const xAxisY = toCanvasY(0);
        const yAxisX = toCanvasX(0);

        for (let x = Math.ceil(state.xMin / xStep) * xStep; x <= state.xMax; x += xStep) {
            if (Math.abs(x) < 0.0001) continue;
            
            const canvasX = toCanvasX(x);
            const labelY = Math.min(Math.max(xAxisY, state.padding + 5), height - state.padding - 20);
            
            ctx.beginPath();
            ctx.moveTo(canvasX, labelY - CONFIG.TICK_LENGTH / 2);
            ctx.lineTo(canvasX, labelY + CONFIG.TICK_LENGTH / 2);
            ctx.strokeStyle = CONFIG.AXIS_COLOR;
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillText(formatNumber(x), canvasX, labelY + 8);
        }

        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';

        for (let y = Math.ceil(state.yMin / yStep) * yStep; y <= state.yMax; y += yStep) {
            if (Math.abs(y) < 0.0001) continue;
            
            const canvasY = toCanvasY(y);
            const labelX = Math.max(Math.min(yAxisX, width - state.padding - 5), state.padding + 20);
            
            ctx.beginPath();
            ctx.moveTo(labelX - CONFIG.TICK_LENGTH / 2, canvasY);
            ctx.lineTo(labelX + CONFIG.TICK_LENGTH / 2, canvasY);
            ctx.strokeStyle = CONFIG.AXIS_COLOR;
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillText(formatNumber(y), labelX - 10, canvasY);
        }

        ctx.restore();
    }

    function formatNumber(num) {
        if (Math.abs(num) < 0.0001) return '0';
        if (Math.abs(num) >= 10000 || Math.abs(num) < 0.01) {
            return num.toExponential(1);
        }
        return parseFloat(num.toFixed(4)).toString();
    }

    function drawParabola() {
        let points = [];
        
        if (state.precomputedPoints && state.precomputedPoints.length > 0) {
            points = state.precomputedPoints.map(p => ({
                x: toCanvasX(p.x),
                y: toCanvasY(p.y),
                rawX: p.x,
                rawY: p.raw_y || p.y,
                visualWeight: p.visual_weight || 0.2
            }));
        } else {
            const step = (state.xMax - state.xMin) / 300;
            for (let x = state.xMin; x <= state.xMax; x += step) {
                const y = state.a * x * x + state.b * x + state.c;
                points.push({ 
                    x: toCanvasX(x), 
                    y: toCanvasY(y),
                    rawX: x,
                    rawY: y,
                    visualWeight: getVisualWeightAt(x)
                });
            }
        }

        ctx.save();

        if (points.length > 0) {
            ctx.beginPath();
            ctx.moveTo(points[0].x, state.padding);
            for (const p of points) {
                ctx.lineTo(p.x, Math.max(state.padding, Math.min(height - state.padding, p.y)));
            }
            ctx.lineTo(points[points.length - 1].x, state.padding);
            ctx.closePath();
            ctx.fillStyle = CONFIG.PARABOLA_FILL;
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);
            for (let i = 1; i < points.length; i++) {
                ctx.lineTo(points[i].x, points[i].y);
            }
            ctx.strokeStyle = CONFIG.PARABOLA_COLOR;
            ctx.lineWidth = CONFIG.PARABOLA_WIDTH;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.stroke();

            if (state.viewMode === 'log_scale' || state.isLargeCoefficient) {
                drawModeIndicator();
            }
        }

        ctx.restore();
    }

    function getVisualWeightAt(x) {
        const vertex_x = -state.b / (2 * state.a);
        const roots = state.realRoots;
        
        let max_weight = 0.2;
        
        const vertex_distance = Math.abs(x - vertex_x);
        if (vertex_distance < 2.0) {
            const weight = 1.0 * (1 - vertex_distance / 2.0);
            max_weight = Math.max(max_weight, weight);
        }
        
        for (const root of roots) {
            const root_distance = Math.abs(x - root);
            if (root_distance < 1.5) {
                const weight = 0.9 * (1 - root_distance / 1.5);
                max_weight = Math.max(max_weight, weight);
            }
        }
        
        const y_intercept_distance = Math.abs(x);
        if (y_intercept_distance < 1.0) {
            const weight = 0.6 * (1 - y_intercept_distance / 1.0);
            max_weight = Math.max(max_weight, weight);
        }
        
        return max_weight;
    }

    function drawModeIndicator() {
        ctx.save();
        
        const indicatorX = state.padding + 10;
        const indicatorY = state.padding + 25;
        
        let modeText = '';
        let modeColor = '#6366f1';
        
        if (state.viewMode === 'log_scale') {
            modeText = '对数刻度模式';
            modeColor = '#8b5cf6';
        } else if (state.viewMode === 'focus') {
            modeText = '聚焦模式';
            modeColor = '#f59e0b';
        } else if (state.isLargeCoefficient) {
            modeText = '大系数优化';
            modeColor = '#ef4444';
        }
        
        if (modeText) {
            ctx.font = 'bold 12px Arial';
            ctx.fillStyle = modeColor;
            ctx.fillText(modeText, indicatorX, indicatorY);
            
            if (state.difficultyInfo) {
                ctx.font = '10px Arial';
                ctx.fillStyle = '#64748b';
                ctx.fillText(`系数难度: ${Math.round(state.difficultyInfo.coefficient_difficulty * 100)}%`, 
                    indicatorX, indicatorY + 16);
            }
        }
        
        ctx.restore();
    }

    function setViewMode(mode, options = {}) {
        state.viewMode = mode;
        
        if (options.logScaleFactor !== undefined) {
            state.logScaleFactor = options.logScaleFactor;
        }
        
        if (options.isLargeCoefficient !== undefined) {
            state.isLargeCoefficient = options.isLargeCoefficient;
        }
        
        if (options.difficultyInfo !== undefined) {
            state.difficultyInfo = options.difficultyInfo;
        }
    }

    function setPrecomputedPoints(points) {
        if (points && points.length > 0) {
            state.precomputedPoints = points;
            
            const vertex_x = -state.b / (2 * state.a);
            const vertex_point = points.find(p => Math.abs(p.x - vertex_x) < 0.5);
            if (vertex_point) {
                state.vertexY = vertex_point.y;
            }
        } else {
            state.precomputedPoints = null;
            state.vertexY = null;
        }
    }

    function drawVertex() {
        const vertex = calculateVertex();
        const canvasX = toCanvasX(vertex.x);
        const canvasY = toCanvasY(vertex.y);

        if (canvasX < state.padding || canvasX > width - state.padding ||
            canvasY < state.padding || canvasY > height - state.padding) {
            return;
        }

        ctx.save();

        ctx.beginPath();
        ctx.arc(canvasX, canvasY, CONFIG.VERTEX_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.VERTEX_COLOR;
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
    }

    function drawYIntercept() {
        const yIntercept = calculateYIntercept();
        const canvasX = toCanvasX(yIntercept.x);
        const canvasY = toCanvasY(yIntercept.y);

        if (canvasX < state.padding || canvasX > width - state.padding ||
            canvasY < state.padding || canvasY > height - state.padding) {
            return;
        }

        ctx.save();

        ctx.beginPath();
        ctx.arc(canvasX, canvasY, CONFIG.Y_INTERCEPT_RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.Y_INTERCEPT_COLOR;
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
    }

    function drawRealRoots() {
        ctx.save();

        for (const root of state.realRoots) {
            const canvasX = toCanvasX(root);
            const canvasY = toCanvasY(0);

            if (canvasX < state.padding || canvasX > width - state.padding) continue;

            ctx.beginPath();
            ctx.arc(canvasX, canvasY, CONFIG.ROOT_RADIUS, 0, Math.PI * 2);
            ctx.fillStyle = CONFIG.ROOT_COLOR;
            ctx.fill();
            ctx.strokeStyle = 'white';
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(canvasX - CONFIG.ROOT_RADIUS, canvasY - CONFIG.ROOT_RADIUS);
            ctx.lineTo(canvasX + CONFIG.ROOT_RADIUS, canvasY + CONFIG.ROOT_RADIUS);
            ctx.moveTo(canvasX + CONFIG.ROOT_RADIUS, canvasY - CONFIG.ROOT_RADIUS);
            ctx.lineTo(canvasX - CONFIG.ROOT_RADIUS, canvasY + CONFIG.ROOT_RADIUS);
            ctx.strokeStyle = 'white';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        ctx.restore();
    }

    function drawUserRoots() {
        ctx.save();

        state.userRoots.forEach((root, index) => {
            if (root === null || isNaN(root)) return;

            const canvasX = toCanvasX(root);
            const canvasY = toCanvasY(0);

            if (canvasX < state.padding || canvasX > width - state.padding) return;

            const isHovered = interaction.hoverTarget && 
                interaction.hoverTarget.type === 'user_root' && 
                interaction.hoverTarget.index === index;
            const isDragged = interaction.isDragging && 
                interaction.dragTarget && 
                interaction.dragTarget.type === 'user_root' && 
                interaction.dragTarget.index === index;

            const radius = isHovered || isDragged ? CONFIG.USER_ROOT_RADIUS + 4 : CONFIG.USER_ROOT_RADIUS;

            ctx.beginPath();
            ctx.moveTo(canvasX, canvasY - radius);
            ctx.lineTo(canvasX + radius * 0.866, canvasY + radius * 0.5);
            ctx.lineTo(canvasX - radius * 0.866, canvasY + radius * 0.5);
            ctx.closePath();
            ctx.fillStyle = CONFIG.USER_ROOT_COLOR;
            ctx.fill();
            ctx.strokeStyle = 'white';
            ctx.lineWidth = 2;
            ctx.stroke();

            if (isHovered || isDragged) {
                ctx.beginPath();
                ctx.arc(canvasX, canvasY, radius + 4, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        });

        ctx.restore();
    }

    function drawDragHandle() {
        const handlePos = getAHandlePosition();
        const canvasX = toCanvasX(handlePos.x);
        const canvasY = toCanvasY(handlePos.y);

        const isHovered = interaction.hoverTarget && interaction.hoverTarget.type === 'a_handle';
        const isDragged = interaction.isDragging && interaction.dragTarget && interaction.dragTarget.type === 'a_handle';

        ctx.save();

        const size = isHovered || isDragged ? CONFIG.DRAG_HANDLE_SIZE + 4 : CONFIG.DRAG_HANDLE_SIZE;

        ctx.beginPath();
        ctx.arc(canvasX, canvasY, size, 0, Math.PI * 2);
        ctx.fillStyle = CONFIG.DRAG_HANDLE_COLOR;
        ctx.fill();
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = 'white';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(canvasX - size / 2, canvasY);
        ctx.lineTo(canvasX + size / 2, canvasY);
        ctx.moveTo(canvasX, canvasY - size / 2);
        ctx.lineTo(canvasX, canvasY + size / 2);
        ctx.stroke();

        if (isHovered || isDragged) {
            ctx.beginPath();
            ctx.arc(canvasX, canvasY, size + 6, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px ' + getComputedStyle(document.body).fontFamily;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('a', canvasX, canvasY + size + 4);

        ctx.restore();
    }

    function drawHoverIndicator() {
        if (!interaction.hoverTarget) return;

        const target = interaction.hoverTarget;
        ctx.save();

        ctx.beginPath();
        ctx.arc(target.canvasX, target.canvasY, target.radius + 6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, 0.6)`;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
    }

    function drawTooltip() {
        if (!interaction.hoverTarget) return;

        const target = interaction.hoverTarget;
        let text = target.label;

        if (target.type === 'a_handle') {
            text = `调整开口 (a ≈ ${state.a.toFixed(2)})`;
        } else if (target.type === 'vertex') {
            const vertex = calculateVertex();
            text = `顶点 (${formatNumber(vertex.x)}, ${formatNumber(vertex.y)})`;
        } else if (target.type === 'user_root') {
            const value = state.userRoots[target.index];
            text = `x${target.index + 1} ≈ ${formatNumber(value)}`;
        }

        ctx.save();

        ctx.font = `12px ${getComputedStyle(document.body).fontFamily}`;
        const padding = 8;
        const margin = 12;
        const textMetrics = ctx.measureText(text);
        const boxWidth = textMetrics.width + padding * 2;
        const boxHeight = 24;

        let x = target.canvasX + margin;
        let y = target.canvasY - margin - boxHeight;

        if (x + boxWidth > width - state.padding) {
            x = target.canvasX - margin - boxWidth;
        }
        if (y < state.padding) {
            y = target.canvasY + margin;
        }

        ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1;
        roundRect(ctx, x, y, boxWidth, boxHeight, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + padding, y + boxHeight / 2);

        ctx.restore();
    }

    function roundRect(ctx, x, y, w, h, r) {
        if (w < 2 * r) r = w / 2;
        if (h < 2 * r) r = h / 2;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    function setCoefficients(a, b, c) {
        state.a = a;
        state.b = b;
        state.c = c;
        state.realRoots = calculateRoots();
        render();
    }

    function setView(xMin, xMax, yMin, yMax) {
        state.xMin = xMin;
        state.xMax = xMax;
        state.yMin = yMin;
        state.yMax = yMax;
        render();
    }

    function setUserRoots(roots) {
        state.userRoots = roots.map(r => r === null ? null : parseFloat(r));
        render();
    }

    function setRealRoots(roots) {
        state.realRoots = roots.map(r => parseFloat(r));
        render();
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
            userRoots: [...state.userRoots]
        };
    }

    function setCallback(name, callback) {
        if (callbacks.hasOwnProperty(name)) {
            callbacks[name] = callback;
        }
    }

    function destroy() {
        if (animationFrame) {
            cancelAnimationFrame(animationFrame);
        }
        if (resizeObserver) {
            resizeObserver.disconnect();
        }
    }

    return {
        init: init,
        setCoefficients: setCoefficients,
        setView: setView,
        setUserRoots: setUserRoots,
        setRealRoots: setRealRoots,
        getState: getState,
        setCallback: setCallback,
        render: render,
        resize: resize,
        recalculateOptimalView: recalculateOptimalView,
        setViewMode: setViewMode,
        setPrecomputedPoints: setPrecomputedPoints,
        getVisualWeightAt: getVisualWeightAt,
        destroy: destroy
    };

})();
