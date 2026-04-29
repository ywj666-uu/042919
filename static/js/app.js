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
        mathJaxReady: false,
        voiceRecognition: null,
        isListening: false,
        currentListeningField: null,
        recognitionSupported: false,
        synthesisSupported: false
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
        resetViewBtn: document.getElementById('reset-view-btn'),
        voiceStatus: document.getElementById('voice-status'),
        voiceText: document.getElementById('voice-text'),
        voiceBtnX1: document.getElementById('voice-btn-x1'),
        voiceBtnX2: document.getElementById('voice-btn-x2'),
        voiceCommandBtn: document.getElementById('voice-command-btn'),
        voiceCommandStatus: document.getElementById('voice-command-status'),
        aiConversationCard: document.getElementById('ai-conversation-card'),
        aiConversationBody: document.getElementById('ai-conversation-body'),
        closeAiBtn: document.getElementById('close-ai-btn')
    };

    const VoiceParser = {
        chineseNumbers: {
            '零': 0, '〇': 0, '0': 0,
            '一': 1, '壹': 1, '1': 1,
            '二': 2, '两': 2, '贰': 2, '2': 2,
            '三': 3, '叁': 3, '3': 3,
            '四': 4, '肆': 4, '4': 4,
            '五': 5, '伍': 5, '5': 5,
            '六': 6, '陆': 6, '6': 6,
            '七': 7, '柒': 7, '7': 7,
            '八': 8, '捌': 8, '8': 8,
            '九': 9, '玖': 9, '9': 9,
            '十': 10, '拾': 10,
            '百': 100, '佰': 100,
            '千': 1000, '仟': 1000,
            '万': 10000, '萬': 10000
        },

        parseChineseNumber(text) {
            if (!text) return null;
            
            const arabicMatch = text.match(/-?\d+(\.\d+)?/);
            if (arabicMatch) {
                return parseFloat(arabicMatch[0]);
            }
            
            let result = 0;
            let temp = 0;
            let isNegative = false;
            
            if (text.includes('负') || text.includes('-')) {
                isNegative = true;
                text = text.replace(/负/g, '').replace(/-/g, '');
            }
            
            const chars = text.split('');
            for (let char of chars) {
                const num = this.chineseNumbers[char];
                if (num !== undefined) {
                    if (num >= 10) {
                        if (temp === 0) temp = 1;
                        result += temp * num;
                        temp = 0;
                    } else {
                        temp = num;
                    }
                }
            }
            result += temp;
            
            if (text.includes('点') || text.includes('.')) {
                const parts = text.split(/[点.]/);
                if (parts.length > 1) {
                    let decimal = 0;
                    let decimalChars = parts[1].split('');
                    for (let i = 0; i < decimalChars.length; i++) {
                        const num = this.chineseNumbers[decimalChars[i]];
                        if (num !== undefined) {
                            decimal += num * Math.pow(10, -(i + 1));
                        }
                    }
                    result += decimal;
                }
            }
            
            return isNegative ? -result : result;
        },

        parseRootAssignment(text) {
            const patterns = [
                /(x\s*[₁12])\s*[=等于是为\s:：]*(-?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)/gi,
                /([xX][₁₁2])\s*[=等于是为\s:：]*(-?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)/gi,
                /(第一个根|第一根|x1|X1)\s*[=等于是为\s:：]*(-?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)/gi,
                /(第二个根|第二根|x2|X2)\s*[=等于是为\s:：]*(-?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)/gi,
            ];
            
            let results = { x1: null, x2: null };
            
            for (let pattern of patterns) {
                let match;
                while ((match = pattern.exec(text)) !== null) {
                    let key = match[1].toLowerCase();
                    let valueText = match[2];
                    let value = this.parseChineseNumber(valueText);
                    
                    if (key.includes('1') || key.includes('₁') || key.includes('第一') || key.includes('第一个')) {
                        results.x1 = value;
                    } else if (key.includes('2') || key.includes('₂') || key.includes('第二') || key.includes('第二个')) {
                        results.x2 = value;
                    }
                }
            }
            
            if (results.x1 === null && results.x2 === null) {
                const numbers = [];
                const numPattern = /-?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+/g;
                let match;
                while ((match = numPattern.exec(text)) !== null) {
                    const num = this.parseChineseNumber(match[0]);
                    if (num !== null) {
                        numbers.push(num);
                    }
                }
                
                if (numbers.length >= 1) results.x1 = numbers[0];
                if (numbers.length >= 2) results.x2 = numbers[1];
            }
            
            return results;
        },

        parseCommand(text) {
            const lowerText = text.toLowerCase().trim();
            
            if (/提交|确认答案|交卷|提交答案/.test(lowerText)) {
                return { type: 'submit' };
            }
            
            if (/显示答案|看答案|答案是什么|正确答案/.test(lowerText)) {
                return { type: 'reveal' };
            }
            
            if (/下一题|下一个|下道题|next/.test(lowerText)) {
                return { type: 'next' };
            }
            
            if (/上一题|上一个|上道题|previous/.test(lowerText)) {
                return { type: 'prev' };
            }
            
            if (/统计|成绩|记录|数据|statistics|stats/.test(lowerText)) {
                return { type: 'stats' };
            }
            
            if (/放大|zoom in|变大/.test(lowerText)) {
                return { type: 'zoom_in' };
            }
            
            if (/缩小|zoom out|变小/.test(lowerText)) {
                return { type: 'zoom_out' };
            }
            
            if (/重置|reset|恢复/.test(lowerText)) {
                return { type: 'reset_view' };
            }
            
            if (/x[₁12]|根等于|x1|x2/.test(lowerText) || 
                /[负零一二两三四五六七八九十百千万点]+/.test(text) ||
                /\d+/.test(text)) {
                const roots = this.parseRootAssignment(text);
                if (roots.x1 !== null || roots.x2 !== null) {
                    return { type: 'set_roots', x1: roots.x1, x2: roots.x2 };
                }
            }
            
            if (/为什么|怎么|什么是|解释|讲解|说明|什么/.test(text)) {
                return { type: 'question', text: text };
            }
            
            return { type: 'unknown', text: text };
        }
    };

    const AIAssistant = {
        knowledgeBase: {
            '开口向上': '当一元二次方程的二次项系数 a > 0 时，抛物线开口向上。你可以想象一个笑脸形状 😊。',
            '开口向下': '当一元二次方程的二次项系数 a < 0 时，抛物线开口向下。你可以想象一个哭脸形状 😢。',
            '判别式': '判别式 Δ = b² - 4ac 决定了方程根的情况：\n• Δ > 0：两个不同的实根\n• Δ = 0：一个重根\n• Δ < 0：两个共轭复根',
            'Δ=0': '当判别式 Δ = 0 时，方程有且只有一个实根（重根）。这时抛物线与x轴相切于一点。',
            'Δ大于0': '当判别式 Δ > 0 时，方程有两个不同的实根。这时抛物线与x轴交于两个不同的点。',
            'Δ小于0': '当判别式 Δ < 0 时，方程没有实根，只有两个共轭复根。这时抛物线与x轴没有交点。',
            '一元二次方程': '一元二次方程的一般形式是 ax² + bx + c = 0 (a ≠ 0)。\n解法有：\n1. 公式法：x = (-b ± √Δ) / 2a\n2. 因式分解法\n3. 配方法',
            '求根公式': '一元二次方程的求根公式是：\n\nx₁,₂ = (-b ± √(b² - 4ac)) / 2a\n\n其中 Δ = b² - 4ac 称为判别式。',
            '顶点': '抛物线的顶点坐标是 (-b/(2a), f(-b/(2a)))。\n当 a > 0 时，顶点是最低点；\n当 a < 0 时，顶点是最高点。',
            '对称轴': '抛物线的对称轴是直线 x = -b/(2a)。\n这条直线垂直于x轴，并经过顶点。',
            '韦达定理': '韦达定理描述了根与系数的关系：\n• x₁ + x₂ = -b/a\n• x₁ × x₂ = c/a\n\n利用韦达定理可以在不解方程的情况下计算根的和与积。',
            '因式分解': '因式分解法解一元二次方程：\n1. 将方程化为标准形式\n2. 将二次三项式分解为两个一次式的乘积\n3. 令每个一次式等于0，解出根\n\n例如：x² - 5x + 6 = 0 可分解为 (x-2)(x-3) = 0，根为 x=2 和 x=3。',
            '配方法': '配方法解一元二次方程步骤：\n1. 将常数项移到等号右边\n2. 两边同时除以二次项系数a\n3. 两边同时加上一次项系数一半的平方\n4. 左边配成完全平方，右边合并\n5. 开平方求解',
            '图像为什么开口向上': '这取决于二次项系数 a 的符号：\n• 当 a > 0 时，x² 的系数为正，随着 |x| 增大，函数值趋向正无穷，所以开口向上。\n• 当 a < 0 时，x² 的系数为负，随着 |x| 增大，函数值趋向负无穷，所以开口向下。\n\n你可以把 a 看作是"开口方向控制器"！'
        },

        answerQuestion(question, currentQuestion) {
            const q = question.toLowerCase();
            
            for (let [key, answer] of Object.entries(this.knowledgeBase)) {
                if (q.includes(key.toLowerCase())) {
                    return answer;
                }
            }
            
            if (currentQuestion) {
                if (q.includes('a') || q.includes('二次项系数')) {
                    return `当前方程的二次项系数 a = ${currentQuestion.a}。${currentQuestion.a > 0 ? '因为 a > 0，所以抛物线开口向上。' : '因为 a < 0，所以抛物线开口向下。'}`;
                }
                if (q.includes('b') || q.includes('一次项系数')) {
                    return `当前方程的一次项系数 b = ${currentQuestion.b}。`;
                }
                if (q.includes('c') || q.includes('常数项')) {
                    return `当前方程的常数项 c = ${currentQuestion.c}。`;
                }
                if (q.includes('判别式') || q.includes('delta') || q.includes('Δ')) {
                    const delta = currentQuestion.discriminant;
                    let explanation = `当前方程的判别式 Δ = b² - 4ac = ${currentQuestion.b}² - 4×${currentQuestion.a}×${currentQuestion.c} = ${delta}。\n\n`;
                    if (delta > 0) {
                        explanation += 'Δ > 0，方程有两个不同的实根。';
                    } else if (delta === 0) {
                        explanation += 'Δ = 0，方程有一个重根。';
                    } else {
                        explanation += 'Δ < 0，方程有两个共轭复根。';
                    }
                    return explanation;
                }
                if (q.includes('真实根') || q.includes('正确答案') || q.includes('根是多少') || q.includes('解')) {
                    if (currentQuestion.solution_type === 'real_equal') {
                        return `当前方程的根是 x = ${currentQuestion.x1}（重根）。`;
                    } else if (currentQuestion.solution_type === 'real_distinct') {
                        return `当前方程的两个根是 x₁ = ${currentQuestion.x1}，x₂ = ${currentQuestion.x2}。`;
                    } else {
                        return '当前方程没有实根，只有复数根。';
                    }
                }
            }
            
            return '这是一个很好的问题！我是一个AI数学助教，可以回答关于一元二次方程的问题。你可以问我：\n\n• "判别式是什么？"\n• "为什么图像开口向上？"\n• "韦达定理是什么？"\n• "配方法怎么用？"';
        }
    };

    const VoiceModule = {
        init() {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            const SpeechGrammarList = window.SpeechGrammarList || window.webkitSpeechGrammarList;
            
            if (SpeechRecognition) {
                state.recognitionSupported = true;
                state.voiceRecognition = new SpeechRecognition();
                
                if (SpeechGrammarList) {
                    const grammar = '#JSGF V1.0; grammar commands; public <command> = (提交 | 显示答案 | 下一题 | 上一题 | x1 | x2 | 放大 | 缩小 | 重置 | 为什么 | 什么是 | 解释);'
                    const speechRecognitionList = new SpeechGrammarList();
                    speechRecognitionList.addFromString(grammar, 1);
                    state.voiceRecognition.grammars = speechRecognitionList;
                }
                
                state.voiceRecognition.continuous = false;
                state.voiceRecognition.interimResults = true;
                state.voiceRecognition.lang = 'zh-CN';
                
                state.voiceRecognition.onstart = () => {
                    state.isListening = true;
                    this.updateUIListening(true);
                };
                
                state.voiceRecognition.onend = () => {
                    state.isListening = false;
                    this.updateUIListening(false);
                };
                
                state.voiceRecognition.onresult = (event) => {
                    const result = event.results[event.results.length - 1];
                    const transcript = result[0].transcript;
                    const isFinal = result.isFinal;
                    
                    if (state.currentListeningField) {
                        this.handleFieldVoiceInput(transcript, isFinal);
                    } else {
                        this.handleCommandVoiceInput(transcript, isFinal);
                    }
                };
                
                state.voiceRecognition.onerror = (event) => {
                    console.error('语音识别错误:', event.error);
                    state.isListening = false;
                    this.updateUIListening(false);
                    
                    if (event.error === 'not-allowed') {
                        this.speak('麦克风权限被拒绝，请允许访问麦克风');
                    }
                };
            }
            
            state.synthesisSupported = 'speechSynthesis' in window;
            
            this.setupEventListeners();
        },

        setupEventListeners() {
            if (elements.voiceBtnX1) {
                elements.voiceBtnX1.addEventListener('click', () => {
                    this.startListening('x1');
                });
            }
            
            if (elements.voiceBtnX2) {
                elements.voiceBtnX2.addEventListener('click', () => {
                    this.startListening('x2');
                });
            }
            
            if (elements.voiceCommandBtn) {
                let isHolding = false;
                
                elements.voiceCommandBtn.addEventListener('mousedown', () => {
                    isHolding = true;
                    this.startListening('command');
                });
                
                elements.voiceCommandBtn.addEventListener('touchstart', (e) => {
                    e.preventDefault();
                    isHolding = true;
                    this.startListening('command');
                });
                
                const stopListeningOnRelease = () => {
                    if (isHolding && state.isListening) {
                        setTimeout(() => {
                            if (state.voiceRecognition) {
                                state.voiceRecognition.stop();
                            }
                        }, 500);
                        isHolding = false;
                    }
                };
                
                elements.voiceCommandBtn.addEventListener('mouseup', stopListeningOnRelease);
                elements.voiceCommandBtn.addEventListener('mouseleave', stopListeningOnRelease);
                elements.voiceCommandBtn.addEventListener('touchend', stopListeningOnRelease);
            }
        },

        startListening(field) {
            if (!state.recognitionSupported) {
                alert('您的浏览器不支持语音识别功能，请使用Chrome浏览器');
                return;
            }
            
            if (state.isListening) {
                state.voiceRecognition.stop();
                return;
            }
            
            state.currentListeningField = field;
            
            try {
                state.voiceRecognition.start();
            } catch (e) {
                console.error('语音识别启动失败:', e);
            }
        },

        handleFieldVoiceInput(transcript, isFinal) {
            if (elements.voiceText) {
                elements.voiceText.textContent = transcript;
            }
            
            if (isFinal) {
                const value = VoiceParser.parseChineseNumber(transcript);
                if (value !== null) {
                    if (state.currentListeningField === 'x1' && elements.answerX1) {
                        elements.answerX1.value = value;
                        elements.answerX1.dispatchEvent(new Event('input'));
                        this.speak(`x1已设置为 ${value}`);
                    } else if (state.currentListeningField === 'x2' && elements.answerX2) {
                        elements.answerX2.value = value;
                        elements.answerX2.dispatchEvent(new Event('input'));
                        this.speak(`x2已设置为 ${value}`);
                    }
                }
            }
        },

        handleCommandVoiceInput(transcript, isFinal) {
            if (elements.voiceText) {
                elements.voiceText.textContent = transcript;
            }
            
            if (isFinal) {
                const command = VoiceParser.parseCommand(transcript);
                console.log('语音命令解析:', command);
                
                switch (command.type) {
                    case 'submit':
                        this.speak('正在提交答案');
                        if (elements.submitBtn) elements.submitBtn.click();
                        break;
                        
                    case 'reveal':
                        this.speak('正在显示答案');
                        if (elements.revealBtn) elements.revealBtn.click();
                        break;
                        
                    case 'next':
                        this.speak('下一题');
                        if (elements.nextBtn) elements.nextBtn.click();
                        break;
                        
                    case 'prev':
                        this.speak('上一题');
                        if (elements.prevBtn) elements.prevBtn.click();
                        break;
                        
                    case 'stats':
                        this.speak('查看统计数据');
                        if (elements.statsBtn) elements.statsBtn.click();
                        break;
                        
                    case 'zoom_in':
                        this.speak('放大视图');
                        if (elements.zoomInBtn) elements.zoomInBtn.click();
                        break;
                        
                    case 'zoom_out':
                        this.speak('缩小视图');
                        if (elements.zoomOutBtn) elements.zoomOutBtn.click();
                        break;
                        
                    case 'reset_view':
                        this.speak('重置视图');
                        if (elements.resetViewBtn) elements.resetViewBtn.click();
                        break;
                        
                    case 'set_roots':
                        if (command.x1 !== null && elements.answerX1) {
                            elements.answerX1.value = command.x1;
                            elements.answerX1.dispatchEvent(new Event('input'));
                            this.speak(`x1设置为 ${command.x1}`);
                        }
                        if (command.x2 !== null && elements.answerX2) {
                            elements.answerX2.value = command.x2;
                            elements.answerX2.dispatchEvent(new Event('input'));
                            if (command.x1 === null) {
                                this.speak(`x2设置为 ${command.x2}`);
                            }
                        }
                        break;
                        
                    case 'question':
                        this.handleAIQuestion(command.text);
                        break;
                        
                    default:
                        this.speak(`我没听清楚，你说的是${transcript}吗？`);
                }
            }
        },

        handleAIQuestion(question) {
            const answer = AIAssistant.answerQuestion(question, state.currentQuestion);
            this.speak(answer);
            this.showAIConversation(question, answer);
        },

        showAIConversation(question, answer) {
            if (!elements.aiConversationCard || !elements.aiConversationBody) return;
            
            elements.aiConversationCard.classList.remove('hidden');
            
            const userMessage = document.createElement('div');
            userMessage.className = 'ai-message ai-message-user animate-in';
            userMessage.innerHTML = `
                <div class="ai-avatar">👤</div>
                <div class="ai-message-content">
                    <p>${question}</p>
                </div>
            `;
            
            const assistantMessage = document.createElement('div');
            assistantMessage.className = 'ai-message ai-message-assistant animate-in';
            assistantMessage.innerHTML = `
                <div class="ai-avatar">🤖</div>
                <div class="ai-message-content">
                    <p>${answer.replace(/\n/g, '<br>')}</p>
                </div>
            `;
            
            elements.aiConversationBody.appendChild(userMessage);
            elements.aiConversationBody.appendChild(assistantMessage);
            elements.aiConversationBody.scrollTop = elements.aiConversationBody.scrollHeight;
        },

        updateUIListening(isListening) {
            if (elements.voiceStatus) {
                if (isListening) {
                    elements.voiceStatus.classList.remove('hidden');
                } else {
                    elements.voiceStatus.classList.add('hidden');
                }
            }
            
            [elements.voiceBtnX1, elements.voiceBtnX2].forEach((btn, idx) => {
                if (btn) {
                    if (isListening && state.currentListeningField === (idx === 0 ? 'x1' : 'x2')) {
                        btn.classList.add('active');
                    } else {
                        btn.classList.remove('active');
                    }
                }
            });
            
            if (elements.voiceCommandBtn) {
                if (isListening && state.currentListeningField === 'command') {
                    elements.voiceCommandBtn.classList.add('listening');
                } else {
                    elements.voiceCommandBtn.classList.remove('listening');
                }
            }
            
            if (elements.voiceCommandStatus) {
                if (isListening) {
                    elements.voiceCommandStatus.textContent = '正在听...';
                    elements.voiceCommandStatus.classList.add('listening');
                } else {
                    elements.voiceCommandStatus.textContent = '就绪';
                    elements.voiceCommandStatus.classList.remove('listening');
                }
            }
        },

        speak(text) {
            if (!state.synthesisSupported) return;
            
            window.speechSynthesis.cancel();
            
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = 'zh-CN';
            utterance.rate = 1.0;
            utterance.pitch = 1.0;
            
            const voices = window.speechSynthesis.getVoices();
            const chineseVoice = voices.find(voice => 
                voice.lang.includes('zh') || voice.lang.includes('CN')
            );
            if (chineseVoice) {
                utterance.voice = chineseVoice;
            }
            
            window.speechSynthesis.speak(utterance);
        }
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
        
        VoiceModule.init();
        
        if (elements.closeAiBtn) {
            elements.closeAiBtn.addEventListener('click', () => {
                if (elements.aiConversationCard) {
                    elements.aiConversationCard.classList.add('hidden');
                }
            });
        }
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
                
                console.log('加载题目:', {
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
            VoiceModule.speak('答案正确！太棒了！');
        } else if (data.partial_correct) {
            headerClass = 'partial';
            icon = '◐';
            title = '部分正确';
            VoiceModule.speak('部分正确，继续加油！');
        } else {
            VoiceModule.speak('答案错误，再试试看吧！');
        }

        if (elements.resultHeader) {
            elements.resultHeader.className = 'result-header ' + headerClass;
        }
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
                            stepSize: 2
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
                            color: '#94a3b8'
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
                    duration: 200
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
        VoiceModule.speak(delta > 0 ? '放大视图' : '缩小视图');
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
        VoiceModule.speak('视图已重置');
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
            elements.answerX1.dispatchEvent(new Event('input'));
        }
        if (elements.answerX2 && realRoots.length > 1) {
            elements.answerX2.value = realRoots[1];
            elements.answerX2.dispatchEvent(new Event('input'));
        } else if (elements.answerX2) {
            elements.answerX2.value = '';
        }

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
        renderMath: renderMathWithMathJax,
        speak: (text) => VoiceModule.speak(text)
    };

})();

document.addEventListener('DOMContentLoaded', function() {
    MathLabApp.init();
});
