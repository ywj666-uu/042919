const MathLabApp = (function() {
    'use strict';

    let state = {
        userId: null,
        questionIndex: 0,
        currentQuestion: null,
        startTime: null,
        timerInterval: null,
        chart: null,
        zoomLevel: 1,
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showStats: false,
        userAnswers: [],
        mathJaxReady: false
    };

    const elements = {
        userIdDisplay: document.getElementById('user-id-display'),
        questionCounter: document.getElementById('question-counter'),
        mathEquation: document.getElementById('math-equation'),
        answerX1: document.getElementById('answer-x1'),
        answerX2: document.getElementById('answer-x2'),
        discriminantValue: document.getElementById('discriminant-value'),
        coefficients: document.getElementById('coefficients'),
        timer: document.getElementById('timer'),
        prevBtn: document.getElementById('prev-btn'),
        nextBtn: document.getElementById('next-btn'),
        submitBtn: document.getElementById('submit-btn'),
        revealBtn: document.getElementById('reveal-btn'),
        statsBtn: document.getElementById('stats-btn'),
        resultCard: document.getElementById('result-card'),
        resultHeader: document.getElementById('result-header'),
        resultIcon: document.getElementById('result-icon'),
        resultTitle: document.getElementById('result-title'),
        userAnswerDisplay: document.getElementById('user-answer-display'),
        correctAnswerDisplay: document.getElementById('correct-answer-display'),
        errorAnalysis: document.getElementById('error-analysis'),
        visualHint: document.getElementById('visual-hint'),
        statsPanel: document.getElementById('stats-panel'),
        statTotal: document.getElementById('stat-total'),
        statCorrect: document.getElementById('stat-correct'),
        statAccuracy: document.getElementById('stat-accuracy'),
        statAvgTime: document.getElementById('stat-avg-time'),
        historyList: document.getElementById('history-list'),
        zoomInBtn: document.getElementById('zoom-in-btn'),
        zoomOutBtn: document.getElementById('zoom-out-btn'),
        resetViewBtn: document.getElementById('reset-view-btn')
    };

    function waitForMathJax() {
        return new Promise((resolve) => {
            if (window.MathJax && window.MathJax.typeset) {
                state.mathJaxReady = true;
                resolve();
                return;
            }
            
            const checkInterval = setInterval(() => {
                if (window.MathJax && window.MathJax.typeset) {
                    clearInterval(checkInterval);
                    state.mathJaxReady = true;
                    resolve();
                }
            }, 100);
            
            setTimeout(() => {
                clearInterval(checkInterval);
                state.mathJaxReady = true;
                resolve();
            }, 5000);
        });
    }

    function renderMathWithMathJax(element, latex) {
        if (!element) return;
        
        const displayLatex = `\\[ ${latex} \\]`;
        element.innerHTML = displayLatex;
        
        if (state.mathJaxReady && window.MathJax && window.MathJax.typeset) {
            try {
                window.MathJax.typeset([element]);
            } catch (e) {
                console.warn('MathJax typeset error:', e);
                element.textContent = latex;
            }
        } else {
            element.textContent = latex;
        }
    }

    function init() {
        loadStateFromStorage();
        setupEventListeners();
        
        waitForMathJax().then(() => {
            initializeUser().then(() => {
                loadQuestion(state.questionIndex);
            });
        });
    }

    function loadStateFromStorage() {
        const savedState = localStorage.getItem('mathLabState');
        if (savedState) {
            try {
                const parsed = JSON.parse(savedState);
                state.userId = parsed.userId || null;
                state.questionIndex = parsed.questionIndex || 0;
            } catch (e) {
                console.error('Failed to parse saved state:', e);
            }
        }
    }

    function saveStateToStorage() {
        localStorage.setItem('mathLabState', JSON.stringify({
            userId: state.userId,
            questionIndex: state.questionIndex
        }));
    }

    async function initializeUser() {
        if (!state.userId) {
            try {
                const response = await fetch('/api/generate_visitor_id');
                const data = await response.json();
                if (data.success) {
                    state.userId = data.visitor_id;
                    saveStateToStorage();
                }
            } catch (e) {
                state.userId = 'visitor_' + Date.now();
                saveStateToStorage();
            }
        }
        updateUserIdDisplay();
    }

    function updateUserIdDisplay() {
        if (elements.userIdDisplay) {
            elements.userIdDisplay.textContent = `访客ID: ${state.userId}`;
        }
    }

    function updateQuestionCounter() {
        if (elements.questionCounter) {
            elements.questionCounter.textContent = `题目: ${state.questionIndex + 1} / ∞`;
        }
    }

    function setupEventListeners() {
        if (elements.prevBtn) {
            elements.prevBtn.addEventListener('click', () => navigateQuestion(-1));
        }
        if (elements.nextBtn) {
            elements.nextBtn.addEventListener('click', () => navigateQuestion(1));
        }
        if (elements.submitBtn) {
            elements.submitBtn.addEventListener('click', submitAnswer);
        }
        if (elements.revealBtn) {
            elements.revealBtn.addEventListener('click', revealAnswer);
        }
        if (elements.statsBtn) {
            elements.statsBtn.addEventListener('click', toggleStats);
        }

        if (elements.zoomInBtn) {
            elements.zoomInBtn.addEventListener('click', () => adjustZoom(0.5));
        }
        if (elements.zoomOutBtn) {
            elements.zoomOutBtn.addEventListener('click', () => adjustZoom(-0.5));
        }
        if (elements.resetViewBtn) {
            elements.resetViewBtn.addEventListener('click', resetView);
        }

        [elements.answerX1, elements.answerX2].forEach(input => {
            if (input) {
                input.addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') {
                        submitAnswer();
                    }
                });
                input.addEventListener('input', () => {
                    updateUserMarkersRealTime();
                });
            }
        });
    }

    function navigateQuestion(direction) {
        const newIndex = state.questionIndex + direction;
        if (newIndex >= 0) {
            state.questionIndex = newIndex;
            saveStateToStorage();
            loadQuestion(newIndex);
        }
    }

    async function loadQuestion(questionIndex) {
        showLoading(true);
        hideResult();
        clearInputs();
        
        try {
            const response = await fetch('/api/get_question', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    user_id: state.userId,
                    question_index: questionIndex
                })
            });

            const data = await response.json();
            showLoading(false);

            if (data.success) {
                state.currentQuestion = data.question;
                state.startTime = data.start_time;
                
                console.log('Loaded question:', {
                    equation_latex: data.question.equation_latex,
                    real_roots: data.question.real_roots,
                    a: data.question.a,
                    b: data.question.b,
                    c: data.question.c
                });
                
                updateQuestionDisplay(data.question);
                updateQuestionCounter();
                updateNavigationButtons();
                renderGraph(data.question);
                startTimer();
            } else {
                showMessage(data.message || '加载题目失败');
            }
        } catch (error) {
            showLoading(false);
            console.error('Error loading question:', error);
            showMessage('网络错误，请重试');
        }
    }

    function updateQuestionDisplay(question) {
        if (elements.mathEquation && question.equation_latex) {
            renderMathWithMathJax(elements.mathEquation, question.equation_latex);
        }

        if (elements.discriminantValue) {
            const delta = question.discriminant;
            let deltaText = `Δ = ${delta}`;
            if (delta > 0) {
                deltaText += ' (两个实根)';
            } else if (delta === 0) {
                deltaText += ' (一个重根)';
            } else {
                deltaText += ' (复数根)';
            }
            elements.discriminantValue.textContent = deltaText;
        }

        if (elements.coefficients) {
            elements.coefficients.textContent = `a=${question.a}, b=${question.b}, c=${question.c}`;
        }
    }

    function updateNavigationButtons() {
        if (elements.prevBtn) {
            elements.prevBtn.disabled = state.questionIndex === 0;
        }
    }

    function clearInputs() {
        if (elements.answerX1) elements.answerX1.value = '';
        if (elements.answerX2) elements.answerX2.value = '';
    }

    function hideResult() {
        if (elements.resultCard) {
            elements.resultCard.classList.add('hidden');
        }
    }

    function showResult(data, userAnswers) {
        if (!elements.resultCard) return;

        elements.resultCard.classList.remove('hidden');
        elements.resultCard.classList.add('animate-in');

        let headerClass = 'incorrect';
        let icon = '✗';
        let title = '答案错误';

        if (data.is_correct) {
            headerClass = 'correct';
            icon = '✓';
            title = '答案正确';
        } else if (data.partial_correct) {
            headerClass = 'partial';
            icon = '◐';
            title = '部分正确';
        }

        elements.resultHeader.className = 'result-header ' + headerClass;
        if (elements.resultIcon) elements.resultIcon.textContent = icon;
        if (elements.resultTitle) elements.resultTitle.textContent = title;

        if (elements.userAnswerDisplay) {
            const ua = [];
            if (userAnswers.x1 !== null && userAnswers.x1 !== undefined) ua.push(`x₁ ≈ ${userAnswers.x1}`);
            if (userAnswers.x2 !== null && userAnswers.x2 !== undefined) ua.push(`x₂ ≈ ${userAnswers.x2}`);
            elements.userAnswerDisplay.textContent = ua.length ? ua.join(', ') : '未作答';
        }

        if (elements.correctAnswerDisplay && state.currentQuestion) {
            const q = state.currentQuestion;
            if (q.solution_type === 'real_equal') {
                elements.correctAnswerDisplay.textContent = `x = ${q.x1}`;
            } else if (q.solution_type === 'complex') {
                elements.correctAnswerDisplay.textContent = q.solution_text;
            } else {
                elements.correctAnswerDisplay.textContent = `x₁ = ${q.x1}, x₂ = ${q.x2}`;
            }
        }

        if (elements.errorAnalysis) {
            let errorText = data.message;
            if (data.error_x1 !== null || data.error_x2 !== null) {
                const errors = [];
                if (data.error_x1 !== null) errors.push(`误差₁: ${data.error_x1.toFixed(2)}`);
                if (data.error_x2 !== null) errors.push(`误差₂: ${data.error_x2.toFixed(2)}`);
                if (errors.length) {
                    errorText += ` (${errors.join(', ')})`;
                }
            }
            elements.errorAnalysis.textContent = errorText;
        }

        if (elements.visualHint) {
            elements.visualHint.classList.remove('hidden');
        }

        updateChartWithResults(data, userAnswers);
    }

    function calculateParabolaY(a, b, c, x) {
        return a * x * x + b * x + c;
    }

    function renderGraph(question) {
        const ctx = document.getElementById('function-graph');
        if (!ctx) return;

        const a = question.a;
        const b = question.b;
        const c = question.c;

        const realRoots = question.real_roots || [];
        let baseRange = 5;
        
        if (realRoots.length > 0) {
            baseRange = Math.max(...realRoots.map(Math.abs), 5);
        }
        
        state.xMin = -baseRange - 3;
        state.xMax = baseRange + 3;

        const xPoints = [];
        const yPoints = [];
        const step = (state.xMax - state.xMin) / 200;

        for (let x = state.xMin; x <= state.xMax; x += step) {
            const y = calculateParabolaY(a, b, c, x);
            xPoints.push(x);
            yPoints.push(y);
        }

        const allY = yPoints.concat([0]);
        state.yMin = Math.min(...allY) - 5;
        state.yMax = Math.max(...allY) + 5;

        const datasets = [
            {
                label: `抛物线 y = ${a}x² + ${b > 0 ? '+' : ''}${b}x + ${c > 0 ? '+' : ''}${c}`,
                data: xPoints.map((x, i) => ({ x: x, y: yPoints[i] })),
                borderColor: '#6366f1',
                backgroundColor: 'rgba(99, 102, 241, 0.1)',
                borderWidth: 3,
                pointRadius: 0,
                fill: true,
                tension: 0.1,
                order: 3
            }
        ];

        if (realRoots.length > 0) {
            const rootPoints = realRoots.map(r => ({ x: r, y: 0 }));
            
            datasets.push({
                label: '真实根',
                data: rootPoints,
                backgroundColor: '#10b981',
                borderColor: '#059669',
                borderWidth: 2,
                pointRadius: 10,
                pointHoverRadius: 14,
                showLine: false,
                pointStyle: 'circle',
                order: 1
            });
        }

        if (state.chart) {
            state.chart.destroy();
        }

        state.chart = new Chart(ctx, {
            type: 'scatter',
            data: { datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 500,
                    easing: 'easeOutQuart'
                },
                interaction: {
                    mode: 'nearest',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        backgroundColor: 'rgba(30, 41, 59, 0.95)',
                        titleColor: '#f8fafc',
                        bodyColor: '#94a3b8',
                        borderColor: '#475569',
                        borderWidth: 1,
                        padding: 12,
                        callbacks: {
                            label: function(context) {
                                const label = context.dataset.label || '';
                                const x = context.parsed.x.toFixed(2);
                                const y = context.parsed.y.toFixed(2);
                                return `${label} (x: ${x}, y: ${y})`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        type: 'linear',
                        position: 'center',
                        min: state.xMin,
                        max: state.xMax,
                        grid: {
                            color: 'rgba(71, 85, 105, 0.3)',
                            zeroLineColor: '#94a3b8',
                            zeroLineWidth: 2
                        },
                        ticks: {
                            color: '#94a3b8',
                            stepSize: 2,
                            callback: function(value) {
                                return value;
                            }
                        }
                    },
                    y: {
                        type: 'linear',
                        position: 'center',
                        min: state.yMin,
                        max: state.yMax,
                        grid: {
                            color: 'rgba(71, 85, 105, 0.3)',
                            zeroLineColor: '#94a3b8',
                            zeroLineWidth: 2
                        },
                        ticks: {
                            color: '#94a3b8',
                            callback: function(value) {
                                return value;
                            }
                        }
                    }
                }
            }
        });
    }

    function updateUserMarkersRealTime() {
        if (!state.chart || !state.currentQuestion) return;

        const x1 = parseFloat(elements.answerX1?.value);
        const x2 = parseFloat(elements.answerX2?.value);

        const userPoints = [];
        const userLabels = [];
        
        if (!isNaN(x1)) {
            userPoints.push({ x: x1, y: 0 });
            userLabels.push(`x₁ ≈ ${x1}`);
        }
        if (!isNaN(x2) && x2 !== x1) {
            userPoints.push({ x: x2, y: 0 });
            userLabels.push(`x₂ ≈ ${x2}`);
        }

        let userDatasetIndex = -1;
        state.chart.data.datasets.forEach((ds, idx) => {
            if (ds.label && ds.label.startsWith('您的答案')) {
                userDatasetIndex = idx;
            }
        });

        if (userPoints.length > 0) {
            const userDataset = {
                label: `您的答案: ${userLabels.join(', ')}`,
                data: userPoints,
                backgroundColor: '#f59e0b',
                borderColor: '#d97706',
                borderWidth: 2,
                pointRadius: 12,
                pointHoverRadius: 16,
                showLine: false,
                pointStyle: 'triangle',
                order: 2,
                animation: {
                    duration: 300
                }
            };

            if (userDatasetIndex >= 0) {
                state.chart.data.datasets[userDatasetIndex] = userDataset;
            } else {
                state.chart.data.datasets.push(userDataset);
            }
        } else if (userDatasetIndex >= 0) {
            state.chart.data.datasets.splice(userDatasetIndex, 1);
        }

        state.chart.update('none');
    }

    function updateChartWithResults(result, userAnswers) {
        if (!state.chart || !state.currentQuestion) return;

        const a = state.currentQuestion.a;
        const b = state.currentQuestion.b;
        const c = state.currentQuestion.c;

        let errorDatasetIndex = -1;
        state.chart.data.datasets.forEach((ds, idx) => {
            if (ds.label === '误差线') {
                errorDatasetIndex = idx;
            }
        });

        const errorLines = [];
        
        if (userAnswers.x1 !== null && !isNaN(userAnswers.x1)) {
            const realRoots = state.currentQuestion.real_roots || [];
            if (realRoots.length > 0) {
                let nearestRoot = realRoots[0];
                let minDist = Math.abs(userAnswers.x1 - realRoots[0]);
                
                for (const root of realRoots) {
                    const dist = Math.abs(userAnswers.x1 - root);
                    if (dist < minDist) {
                        minDist = dist;
                        nearestRoot = root;
                    }
                }
                
                errorLines.push({ x: userAnswers.x1, y: 0 });
                errorLines.push({ x: nearestRoot, y: 0 });
            }
        }

        if (errorLines.length >= 2) {
            const errorDataset = {
                label: '误差线',
                data: errorLines,
                borderColor: result.is_correct ? '#10b981' : '#ef4444',
                borderWidth: 3,
                borderDash: [8, 4],
                pointRadius: 0,
                showLine: true,
                order: 4
            };

            if (errorDatasetIndex >= 0) {
                state.chart.data.datasets[errorDatasetIndex] = errorDataset;
            } else {
                state.chart.data.datasets.push(errorDataset);
            }
        } else if (errorDatasetIndex >= 0) {
            state.chart.data.datasets.splice(errorDatasetIndex, 1);
        }

        let userDatasetIndex = -1;
        state.chart.data.datasets.forEach((ds, idx) => {
            if (ds.label && ds.label.startsWith('您的答案')) {
                userDatasetIndex = idx;
            }
        });

        if (userDatasetIndex >= 0) {
            const color = result.is_correct ? '#10b981' : 
                         (result.partial_correct ? '#f59e0b' : '#ef4444');
            state.chart.data.datasets[userDatasetIndex].backgroundColor = color;
            state.chart.data.datasets[userDatasetIndex].borderColor = color;
        }

        state.chart.update('active');
    }

    function adjustZoom(delta) {
        if (!state.chart) return;
        
        state.zoomLevel = Math.max(0.5, Math.min(5, state.zoomLevel + delta));
        
        const centerX = (state.xMin + state.xMax) / 2;
        const centerY = (state.yMin + state.yMax) / 2;
        const xRange = (state.xMax - state.xMin) / state.zoomLevel;
        const yRange = (state.yMax - state.yMin) / state.zoomLevel;
        
        state.chart.options.scales.x.min = centerX - xRange / 2;
        state.chart.options.scales.x.max = centerX + xRange / 2;
        state.chart.options.scales.y.min = centerY - yRange / 2;
        state.chart.options.scales.y.max = centerY + yRange / 2;
        
        state.chart.update('active');
    }

    function resetView() {
        if (!state.chart || !state.currentQuestion) return;
        
        const realRoots = state.currentQuestion.real_roots || [];
        let baseRange = 5;
        
        if (realRoots.length > 0) {
            baseRange = Math.max(...realRoots.map(Math.abs), 5);
        }
        
        state.xMin = -baseRange - 3;
        state.xMax = baseRange + 3;
        state.zoomLevel = 1;
        
        const a = state.currentQuestion.a;
        const b = state.currentQuestion.b;
        const c = state.currentQuestion.c;
        
        const yValues = [];
        const step = (state.xMax - state.xMin) / 100;
        for (let x = state.xMin; x <= state.xMax; x += step) {
            yValues.push(a * x * x + b * x + c);
        }
        
        const allY = yValues.concat([0]);
        state.yMin = Math.min(...allY) - 5;
        state.yMax = Math.max(...allY) + 5;
        
        state.chart.options.scales.x.min = state.xMin;
        state.chart.options.scales.x.max = state.xMax;
        state.chart.options.scales.y.min = state.yMin;
        state.chart.options.scales.y.max = state.yMax;
        
        state.chart.update('active');
    }

    async function submitAnswer() {
        if (!state.currentQuestion) return;

        stopTimer();

        const answerX1 = elements.answerX1?.value;
        const answerX2 = elements.answerX2?.value;

        showLoading(true);

        try {
            const response = await fetch('/api/submit_answer', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    user_id: state.userId,
                    question_index: state.questionIndex,
                    answer_x1: answerX1,
                    answer_x2: answerX2,
                    start_time: state.startTime
                })
            });

            const data = await response.json();
            showLoading(false);

            if (data.success) {
                const userAnswers = {
                    x1: answerX1 ? parseFloat(answerX1) : null,
                    x2: answerX2 ? parseFloat(answerX2) : null
                };
                showResult(data, userAnswers);
            } else {
                showMessage(data.message || '提交失败');
            }
        } catch (error) {
            showLoading(false);
            console.error('Error submitting answer:', error);
            showMessage('网络错误，请重试');
        }
    }

    function revealAnswer() {
        if (!state.currentQuestion) return;

        const q = state.currentQuestion;
        const realRoots = q.real_roots || [];
        
        if (elements.answerX1 && realRoots.length > 0) {
            elements.answerX1.value = realRoots[0];
        }
        if (elements.answerX2 && realRoots.length > 1) {
            elements.answerX2.value = realRoots[1];
        } else if (elements.answerX2) {
            elements.answerX2.value = '';
        }

        updateUserMarkersRealTime();

        const fakeResult = {
            is_correct: true,
            partial_correct: true,
            message: '答案已显示',
            error_x1: 0,
            error_x2: realRoots.length > 1 ? 0 : null
        };

        const userAnswers = {
            x1: realRoots[0],
            x2: realRoots.length > 1 ? realRoots[1] : null
        };

        showResult(fakeResult, userAnswers);
    }

    async function toggleStats() {
        state.showStats = !state.showStats;
        
        if (state.showStats) {
            await loadStats();
            if (elements.statsPanel) {
                elements.statsPanel.classList.remove('hidden');
                elements.statsPanel.classList.add('animate-in');
            }
        } else {
            if (elements.statsPanel) {
                elements.statsPanel.classList.add('hidden');
            }
        }
    }

    async function loadStats() {
        try {
            const response = await fetch(`/api/user_stats?user_id=${encodeURIComponent(state.userId)}`);
            const data = await response.json();

            if (data.success) {
                if (elements.statTotal) elements.statTotal.textContent = data.total_attempts;
                if (elements.statCorrect) elements.statCorrect.textContent = data.correct_attempts;
                if (elements.statAccuracy) elements.statAccuracy.textContent = `${data.accuracy}%`;
                if (elements.statAvgTime) elements.statAvgTime.textContent = `${data.avg_time_spent}s`;

                if (elements.historyList && data.history) {
                    let historyHtml = '';
                    data.history.forEach(h => {
                        let resultClass = 'incorrect';
                        let resultText = '错误';
                        if (h.is_correct) {
                            resultClass = 'correct';
                            resultText = '正确';
                        } else if (h.partial_correct) {
                            resultClass = 'partial';
                            resultText = '部分正确';
                        }

                        historyHtml += `
                            <div class="history-item ${resultClass}">
                                <div class="history-question">题目 #${h.question_index + 1}: ${h.a}x² + ${h.b}x + ${h.c} = 0</div>
                                <div class="history-detail">您的答案: x₁=${h.user_answer_x1 ?? '-'}, x₂=${h.user_answer_x2 ?? '-'}</div>
                                <div class="history-detail">正确答案: x₁=${h.x1_correct}, x₂=${h.x2_correct}</div>
                                <div class="history-detail">结果: ${resultText} | 用时: ${h.time_spent ?? '-'}s</div>
                            </div>
                        `;
                    });

                    elements.historyList.innerHTML = historyHtml || '<div style="color: var(--text-secondary); text-align: center; padding: 20px;">暂无答题记录</div>';
                }
            }
        } catch (error) {
            console.error('Error loading stats:', error);
        }
    }

    function startTimer() {
        stopTimer();
        let seconds = 0;
        
        if (elements.timer) {
            elements.timer.textContent = '00:00';
        }

        state.timerInterval = setInterval(() => {
            seconds++;
            const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
            const secs = (seconds % 60).toString().padStart(2, '0');
            if (elements.timer) {
                elements.timer.textContent = `${mins}:${secs}`;
            }
        }, 1000);
    }

    function stopTimer() {
        if (state.timerInterval) {
            clearInterval(state.timerInterval);
            state.timerInterval = null;
        }
    }

    function showLoading(show) {
        const buttons = document.querySelectorAll('.btn, .nav-btn, .graph-btn');
        buttons.forEach(btn => {
            if (show) {
                btn.classList.add('loading');
            } else {
                btn.classList.remove('loading');
            }
        });
    }

    function showMessage(msg) {
        alert(msg);
    }

    return {
        init: init,
        renderMath: renderMathWithMathJax
    };

})();

document.addEventListener('DOMContentLoaded', function() {
    MathLabApp.init();
});
