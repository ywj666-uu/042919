const MathLabApp = (function() {
    'use strict';

    const CONFIG = {
        WEBSOCKET_PATH: '/socket.io',
        HEARTBEAT_INTERVAL: 20000,
        RECONNECT_ATTEMPTS: 10,
        RECONNECT_DELAY: 2000,
        RECONNECT_DELAY_MAX: 10000,
        USE_CANVAS_ENGINE: true,
        USE_THREE_ENGINE: true,
        USE_AUDIO_ENGINE: true,
        DEFAULT_RENDER_MODE: '2d'
    };

    let state = {
        userId: null,
        questionIndex: 0,
        currentQuestion: null,
        startTime: null,
        timerInterval: null,
        chart: null,
        canvasEngine: null,
        threeEngine: null,
        audioEngine: null,
        renderMode: CONFIG.DEFAULT_RENDER_MODE,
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
        synthesisSupported: false,
        socket: null,
        isSocketConnected: false,
        reconnectAttempts: 0,
        reconnectDelay: CONFIG.RECONNECT_DELAY,
        heartbeatTimer: null,
        pendingRequests: [],
        xrSupported: false,
        vrSupported: false,
        arSupported: false,
        bciActive: false,
        bciSimulation: false,
        attentionScore: 0.5,
        confusionScore: 0.0,
        cognitiveState: 'neutral',
        bciHistory: [],
        showRiemannSurface: false,
        showHeatmap: false,
        recommendationActive: false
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
        closeAiBtn: document.getElementById('close-ai-btn'),
        connectionDot: document.getElementById('connection-dot'),
        connectionText: document.getElementById('connection-text'),
        connectionStatus: document.getElementById('connection-status'),
        mode2dBtn: document.getElementById('mode-2d-btn'),
        mode3dBtn: document.getElementById('mode-3d-btn'),
        vrBtn: document.getElementById('vr-btn'),
        arBtn: document.getElementById('ar-btn'),
        audioPlayBtn: document.getElementById('audio-play-btn'),
        volumeBtn: document.getElementById('volume-btn'),
        threeContainer: document.getElementById('three-container'),
        functionGraph: document.getElementById('function-graph'),
        audioInfoPanel: document.getElementById('audio-info-panel'),
        closeAudioBtn: document.getElementById('close-audio-btn'),
        audioDescription: document.getElementById('audio-description'),
        volumeSlider: document.getElementById('volume-slider'),
        volumeValue: document.getElementById('volume-value'),
        xrInfoPanel: document.getElementById('xr-info-panel'),
        closeXrBtn: document.getElementById('close-xr-btn'),
        xrStatusText: document.getElementById('xr-status-text')
    };

    const VoiceParser = {
        commandPatterns: {
            set_root: [
                /x[₁1]\s*[=等于是为\s:：]*([-−]?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)/i,
                /x[₂2]\s*[=等于是为\s:：]*([-−]?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)/i,
                /(第一个根|第一根)\s*[=等于是为\s:：]*([-−]?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)/i,
                /(第二个根|第二根)\s*[=等于是为\s:：]*([-−]?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)/i,
            ],
            submit: [/提交|确认答案|交卷|完成/i],
            reveal: [/显示答案|看答案|答案是什么|正确答案/i],
            next: [/下一题|下一个|下道题|next/i],
            prev: [/上一题|上一个|上道题|previous/i],
            stats: [/统计|成绩|记录|数据|statistics|stats/i],
            zoom_in: [/放大|zoom in|变大/i],
            zoom_out: [/缩小|zoom out|变小/i],
            reset: [/重置|reset|恢复|回到原位/i],
            question: [/为什么|怎么|什么是|解释|讲解|说明|什么/i],
        },
        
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
            text = text.replace('−', '-');
            
            let arabicMatch = text.match(/-?\d+(\.\d+)?/);
            if (arabicMatch) {
                try {
                    return parseFloat(arabicMatch[0]);
                } catch (e) {}
            }
            
            let isNegative = false;
            if (text.includes('负') || text.startsWith('-')) {
                isNegative = true;
                text = text.replace('负', '').replace('-', '');
            }
            
            let result = 0;
            let temp = 0;
            
            for (let char of text) {
                if (char in this.chineseNumbers) {
                    let num = this.chineseNumbers[char];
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
            
            if (text.includes('点')) {
                let parts = text.split('点');
                if (parts.length > 1) {
                    let decimal = 0;
                    for (let i = 0; i < parts[1].length; i++) {
                        let c = parts[1][i];
                        if (c in this.chineseNumbers && this.chineseNumbers[c] < 10) {
                            decimal += this.chineseNumbers[c] * Math.pow(10, -(i + 1));
                        }
                    }
                    result += decimal;
                }
            }
            
            return isNegative ? -result : result;
        },
        
        parse(text) {
            if (!text || !text.trim()) {
                return { type: 'empty', text: text };
            }
            
            text = text.trim();
            
            for (let cmdType in this.commandPatterns) {
                for (let pattern of this.commandPatterns[cmdType]) {
                    let matches = pattern.exec(text);
                    if (matches) {
                        if (cmdType === 'set_root') {
                            let fullMatch = matches[0];
                            let value = matches[1] || matches[2];
                            
                            if (fullMatch.includes('1') || fullMatch.includes('₁') || fullMatch.includes('第一')) {
                                return {
                                    type: 'set_root',
                                    root_index: 0,
                                    value: this.parseChineseNumber(value || fullMatch),
                                    text: text,
                                    confidence: 0.85
                                };
                            } else if (fullMatch.includes('2') || fullMatch.includes('₂') || fullMatch.includes('第二')) {
                                return {
                                    type: 'set_root',
                                    root_index: 1,
                                    value: this.parseChineseNumber(value || fullMatch),
                                    text: text,
                                    confidence: 0.85
                                };
                            }
                        }
                        
                        return {
                            type: cmdType,
                            text: text,
                            confidence: 0.9
                        };
                    }
                }
            }
            
            let numbers = [];
            let numPatterns = [
                /-?\d+(\.\d+)?/g,
                /[负]?[零一二两三四五六七八九十百千万点]+/g
            ];
            
            for (let pattern of numPatterns) {
                let match;
                while ((match = pattern.exec(text)) !== null) {
                    let num = this.parseChineseNumber(match[0]);
                    if (num !== null && !numbers.includes(num)) {
                        numbers.push(num);
                    }
                }
            }
            
            if (numbers.length >= 1) {
                return {
                    type: 'set_roots',
                    roots: numbers.slice(0, 2),
                    text: text,
                    confidence: 0.75
                };
            }
            
            return {
                type: 'unknown',
                text: text,
                confidence: 0.3
            };
        }
    };

    const WebSocketManager = {
        init() {
            this.connect();
        },
        
        connect() {
            if (state.socket && state.socket.connected) {
                console.log('[WebSocket] Already connected');
                return;
            }
            
            this.updateConnectionStatus('connecting');
            
            try {
                const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
                const host = window.location.host;
                
                console.log(`[WebSocket] Connecting to ${protocol}//${host}${CONFIG.WEBSOCKET_PATH}`);
                
                state.socket = io(`${protocol}//${host}`, {
                    path: CONFIG.WEBSOCKET_PATH,
                    reconnection: false,
                    transports: ['websocket', 'polling'],
                    timeout: 10000
                });
                
                this.setupListeners();
                
            } catch (e) {
                console.error('[WebSocket] Connection error:', e);
                this.handleDisconnect();
            }
        },
        
        setupListeners() {
            state.socket.on('connect', () => {
                console.log('[WebSocket] Connected');
                state.isSocketConnected = true;
                state.reconnectAttempts = 0;
                state.reconnectDelay = CONFIG.RECONNECT_DELAY;
                
                this.updateConnectionStatus('connected');
                this.startHeartbeat();
                
                if (state.userId) {
                    this.authenticate();
                }
                
                this.processPendingRequests();
            });
            
            state.socket.on('disconnect', (reason) => {
                console.log('[WebSocket] Disconnected:', reason);
                state.isSocketConnected = false;
                this.stopHeartbeat();
                this.updateConnectionStatus('disconnected');
                
                if (reason !== 'io client disconnect') {
                    this.scheduleReconnect();
                }
            });
            
            state.socket.on('connect_error', (error) => {
                console.error('[WebSocket] Connect error:', error);
                this.updateConnectionStatus('disconnected');
                this.scheduleReconnect();
            });
            
            state.socket.on('connected', (data) => {
                console.log('[WebSocket] Server acknowledged:', data);
            });
            
            state.socket.on('authenticated', (data) => {
                console.log('[WebSocket] Authenticated:', data);
                if (data.current_question_index !== undefined) {
                    state.questionIndex = data.current_question_index;
                }
            });
            
            state.socket.on('auth_error', (data) => {
                console.error('[WebSocket] Auth error:', data);
            });
            
            state.socket.on('question', (data) => {
                console.log('[WebSocket] Question received');
                if (data.success && data.question) {
                    handleQuestionData(data);
                }
            });
            
            state.socket.on('question_error', (data) => {
                console.error('[WebSocket] Question error:', data);
                showMessage(data.message || '加载题目失败');
            });
            
            state.socket.on('answer_result', (data) => {
                console.log('[WebSocket] Answer result:', data);
                handleAnswerResult(data);
            });
            
            state.socket.on('submit_error', (data) => {
                console.error('[WebSocket] Submit error:', data);
                showMessage(data.message || '提交失败');
            });
            
            state.socket.on('voice_parsed', (data) => {
                console.log('[WebSocket] Voice parsed:', data);
                handleVoiceParsed(data);
            });
            
            state.socket.on('ai_response', (data) => {
                console.log('[WebSocket] AI response:', data);
                handleAIResponse(data);
            });
            
            state.socket.on('stats', (data) => {
                console.log('[WebSocket] Stats received');
                handleStatsData(data);
            });
            
            state.socket.on('stats_error', (data) => {
                console.error('[WebSocket] Stats error:', data);
            });
            
            state.socket.on('optimal_view', (data) => {
                console.log('[WebSocket] Optimal view received');
                if (data.success) {
                    updateGraphView(data);
                }
            });
            
            state.socket.on('drag_updated', (data) => {
                console.log('[WebSocket] Drag updated:', data);
                if (data.success) {
                    handleDragUpdate(data);
                }
            });
            
            state.socket.on('pong', (data) => {
                console.log('[WebSocket] Heartbeat response');
            });

            state.socket.on('cognitive_state_update', (data) => {
                console.log('[BCI] Cognitive state update:', data);
                handleCognitiveStateUpdate(data);
            });

            state.socket.on('smart_recommendation', (data) => {
                console.log('[BCI] Smart recommendation:', data);
                handleSmartRecommendation(data);
            });

            state.socket.on('heatmap_data', (data) => {
                console.log('[BCI] Heatmap data:', data);
                handleHeatmapData(data);
            });

            state.socket.on('bci_status', (data) => {
                console.log('[BCI] Status:', data);
                handleBCIStatus(data);
            });
        },
        
        updateConnectionStatus(status) {
            if (!elements.connectionDot || !elements.connectionText) return;
            
            elements.connectionDot.className = 'connection-dot';
            elements.connectionDot.classList.add(status);
            
            const statusText = {
                'connecting': '连接中...',
                'connected': '已连接',
                'disconnected': '已断开',
                'reconnecting': '重连中...'
            };
            
            elements.connectionText.textContent = statusText[status] || status;
        },
        
        authenticate() {
            if (!state.socket || !state.userId) return;
            
            console.log('[WebSocket] Authenticating as:', state.userId);
            state.socket.emit('authenticate', { user_id: state.userId });
        },
        
        startHeartbeat() {
            this.stopHeartbeat();
            
            state.heartbeatTimer = setInterval(() => {
                if (state.socket && state.socket.connected) {
                    console.log('[WebSocket] Sending heartbeat');
                    state.socket.emit('ping');
                }
            }, CONFIG.HEARTBEAT_INTERVAL);
        },
        
        stopHeartbeat() {
            if (state.heartbeatTimer) {
                clearInterval(state.heartbeatTimer);
                state.heartbeatTimer = null;
            }
        },
        
        scheduleReconnect() {
            if (state.reconnectAttempts >= CONFIG.RECONNECT_ATTEMPTS) {
                console.error('[WebSocket] Max reconnection attempts reached');
                this.updateConnectionStatus('disconnected');
                return;
            }
            
            state.reconnectAttempts++;
            const delay = Math.min(state.reconnectDelay * Math.pow(1.5, state.reconnectAttempts - 1), CONFIG.RECONNECT_DELAY_MAX);
            
            console.log(`[WebSocket] Scheduling reconnect attempt ${state.reconnectAttempts} in ${delay}ms`);
            this.updateConnectionStatus('reconnecting');
            
            setTimeout(() => {
                if (!state.isSocketConnected) {
                    this.connect();
                }
            }, delay);
        },
        
        handleDisconnect() {
            state.isSocketConnected = false;
            this.stopHeartbeat();
            this.updateConnectionStatus('disconnected');
        },
        
        emit(event, data) {
            if (state.socket && state.socket.connected) {
                state.socket.emit(event, data);
                return true;
            } else {
                console.log(`[WebSocket] Queueing event: ${event}`);
                state.pendingRequests.push({ event, data });
                return false;
            }
        },
        
        processPendingRequests() {
            if (state.pendingRequests.length > 0) {
                console.log(`[WebSocket] Processing ${state.pendingRequests.length} pending requests`);
                state.pendingRequests.forEach(req => {
                    this.emit(req.event, req.data);
                });
                state.pendingRequests = [];
            }
        },
        
        disconnect() {
            if (state.socket) {
                state.socket.disconnect();
            }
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
                    try {
                        const grammar = '#JSGF V1.0; grammar commands; public <command> = (提交 | 显示答案 | 下一题 | 上一题 | x1 | x2 | 放大 | 缩小 | 重置 | 为什么 | 什么是 | 解释);'
                        const speechRecognitionList = new SpeechGrammarList();
                        speechRecognitionList.addFromString(grammar, 1);
                        state.voiceRecognition.grammars = speechRecognitionList;
                    } catch (e) {
                        console.log('Speech grammar not fully supported');
                    }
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
                    const confidence = result[0].confidence;
                    
                    console.log('[Voice] Transcript:', transcript, 'Final:', isFinal);
                    
                    if (elements.voiceText) {
                        elements.voiceText.textContent = transcript;
                    }
                    
                    if (isFinal) {
                        this.processTranscript(transcript, confidence);
                    }
                };
                
                state.voiceRecognition.onerror = (event) => {
                    console.error('[Voice] Recognition error:', event.error);
                    state.isListening = false;
                    this.updateUIListening(false);
                    
                    if (event.error === 'not-allowed') {
                        speak('麦克风权限被拒绝，请允许访问麦克风');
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
                
                const startListening = () => {
                    isHolding = true;
                    this.startListening('command');
                };
                
                const stopListening = () => {
                    if (isHolding && state.isListening) {
                        setTimeout(() => {
                            if (state.voiceRecognition) {
                                try {
                                    state.voiceRecognition.stop();
                                } catch (e) {}
                            }
                        }, 500);
                        isHolding = false;
                    }
                };
                
                elements.voiceCommandBtn.addEventListener('mousedown', startListening);
                elements.voiceCommandBtn.addEventListener('touchstart', (e) => {
                    e.preventDefault();
                    startListening();
                });
                
                elements.voiceCommandBtn.addEventListener('mouseup', stopListening);
                elements.voiceCommandBtn.addEventListener('mouseleave', stopListening);
                elements.voiceCommandBtn.addEventListener('touchend', stopListening);
            }
        },
        
        startListening(field) {
            if (!state.recognitionSupported) {
                alert('您的浏览器不支持语音识别功能，请使用Chrome浏览器');
                return;
            }
            
            if (state.isListening) {
                try {
                    state.voiceRecognition.stop();
                } catch (e) {}
                return;
            }
            
            state.currentListeningField = field;
            
            try {
                state.voiceRecognition.start();
            } catch (e) {
                console.error('[Voice] Failed to start recognition:', e);
            }
        },
        
        processTranscript(transcript, confidence) {
            if (state.socket && state.socket.connected) {
                WebSocketManager.emit('voice_transcript', {
                    user_id: state.userId,
                    transcript: transcript,
                    confidence: confidence
                });
            }
            
            const parsed = VoiceParser.parse(transcript);
            handleVoiceParsed({
                transcript: transcript,
                parsed: parsed
            });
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
        }
    };

    function speak(text) {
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
        
        if (CONFIG.USE_CANVAS_ENGINE) {
            initCanvasEngine();
        }
        
        if (CONFIG.USE_THREE_ENGINE) {
            initThreeEngine();
        }
        
        if (CONFIG.USE_AUDIO_ENGINE) {
            initAudioEngine();
        }
        
        checkXRSupport();
        
        waitForMathJax().then(() => {
            WebSocketManager.init();
            
            initializeUser().then(() => {
                if (state.socket && state.socket.connected) {
                    WebSocketManager.authenticate();
                }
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
        
        if (elements.closeAudioBtn) {
            elements.closeAudioBtn.addEventListener('click', () => {
                if (elements.audioInfoPanel) {
                    elements.audioInfoPanel.classList.add('hidden');
                }
            });
        }
        
        if (elements.closeXrBtn) {
            elements.closeXrBtn.addEventListener('click', () => {
                if (elements.xrInfoPanel) {
                    elements.xrInfoPanel.classList.add('hidden');
                }
            });
        }
    }

    function initCanvasEngine() {
        const canvas = document.getElementById('function-graph');
        if (!canvas || typeof CanvasEngine === 'undefined') {
            console.warn('CanvasEngine not available, falling back to Chart.js');
            CONFIG.USE_CANVAS_ENGINE = false;
            return;
        }

        console.log('[CanvasEngine] Initializing...');
        state.canvasEngine = CanvasEngine;
        state.canvasEngine.init(canvas);

        state.canvasEngine.setCallback('onCoefficientsChange', function(coeffs) {
            if (state.currentQuestion) {
                state.currentQuestion.a = coeffs.a;
                state.currentQuestion.b = coeffs.b;
                state.currentQuestion.c = coeffs.c;

                if (elements.coefficients) {
                    elements.coefficients.textContent = `a=${coeffs.a.toFixed(2)}, b=${coeffs.b.toFixed(2)}, c=${coeffs.c.toFixed(2)}`;
                }

                const discriminant = coeffs.b * coeffs.b - 4 * coeffs.a * coeffs.c;
                if (elements.discriminantValue) {
                    let deltaText = `Δ = ${discriminant.toFixed(2)}`;
                    if (discriminant > 0) {
                        deltaText += ' (两个实根)';
                    } else if (Math.abs(discriminant) < 0.0001) {
                        deltaText += ' (一个重根)';
                    } else {
                        deltaText += ' (复数根)';
                    }
                    elements.discriminantValue.textContent = deltaText;
                }

                updateEquationLatex(coeffs.a, coeffs.b, coeffs.c);

                if (state.socket && state.socket.connected) {
                    WebSocketManager.emit('drag_update', {
                        user_id: state.userId,
                        a: coeffs.a,
                        b: coeffs.b,
                        c: coeffs.c
                    });
                }
            }
        });

        state.canvasEngine.setCallback('onUserRootsChange', function(roots) {
            if (elements.answerX1 && roots[0] !== null) {
                elements.answerX1.value = roots[0].toFixed(2);
            }
            if (elements.answerX2 && roots[1] !== null) {
                elements.answerX2.value = roots[1].toFixed(2);
            }
        });

        state.canvasEngine.setCallback('onDragStart', function(target) {
            console.log('[CanvasEngine] Drag started:', target.type);
        });

        state.canvasEngine.setCallback('onDragEnd', function() {
            console.log('[CanvasEngine] Drag ended');
        });

        console.log('[CanvasEngine] Initialized successfully');
    }

    function initThreeEngine() {
        const container = elements.threeContainer;
        if (!container || typeof ThreeEngine === 'undefined') {
            console.warn('ThreeEngine not available, skipping initialization');
            CONFIG.USE_THREE_ENGINE = false;
            return;
        }

        if (typeof THREE === 'undefined') {
            console.warn('Three.js library not loaded, skipping ThreeEngine initialization');
            CONFIG.USE_THREE_ENGINE = false;
            return;
        }

        console.log('[ThreeEngine] Initializing...');
        state.threeEngine = ThreeEngine;
        
        if (state.renderMode === '3d') {
            container.classList.remove('hidden');
            if (elements.functionGraph) {
                elements.functionGraph.style.display = 'none';
            }
            state.threeEngine.init(container);
        }

        state.threeEngine.setCallback('onCoefficientsChange', function(coeffs) {
            if (state.currentQuestion) {
                state.currentQuestion.a = coeffs.a;
                state.currentQuestion.b = coeffs.b;
                state.currentQuestion.c = coeffs.c;

                if (elements.coefficients) {
                    elements.coefficients.textContent = `a=${coeffs.a.toFixed(2)}, b=${coeffs.b.toFixed(2)}, c=${coeffs.c.toFixed(2)}`;
                }

                const discriminant = coeffs.b * coeffs.b - 4 * coeffs.a * coeffs.c;
                if (elements.discriminantValue) {
                    let deltaText = `Δ = ${discriminant.toFixed(2)}`;
                    if (discriminant > 0) {
                        deltaText += ' (两个实根)';
                    } else if (Math.abs(discriminant) < 0.0001) {
                        deltaText += ' (一个重根)';
                    } else {
                        deltaText += ' (复数根)';
                    }
                    elements.discriminantValue.textContent = deltaText;
                }

                updateEquationLatex(coeffs.a, coeffs.b, coeffs.c);
                updateAudioCoefficients(coeffs.a, coeffs.b, coeffs.c);

                if (state.socket && state.socket.connected) {
                    WebSocketManager.emit('drag_update', {
                        user_id: state.userId,
                        a: coeffs.a,
                        b: coeffs.b,
                        c: coeffs.c
                    });
                }
            }
        });

        state.threeEngine.setCallback('onUserRootsChange', function(roots) {
            if (elements.answerX1 && roots[0] !== null) {
                elements.answerX1.value = roots[0].toFixed(2);
            }
            if (elements.answerX2 && roots[1] !== null) {
                elements.answerX2.value = roots[1].toFixed(2);
            }
        });

        state.threeEngine.setCallback('onGrabStart', function(targetType) {
            console.log('[ThreeEngine] Grab started:', targetType);
            if (state.audioEngine) {
                state.audioEngine.playNote(440, 0.1, 'sine');
            }
        });

        state.threeEngine.setCallback('onGrabEnd', function() {
            console.log('[ThreeEngine] Grab ended');
            if (state.audioEngine) {
                state.audioEngine.playNote(660, 0.1, 'triangle');
            }
        });

        console.log('[ThreeEngine] Initialized successfully');
    }

    function initAudioEngine() {
        if (typeof AudioEngine === 'undefined') {
            console.warn('AudioEngine not available, skipping initialization');
            CONFIG.USE_AUDIO_ENGINE = false;
            return;
        }

        console.log('[AudioEngine] Initializing...');
        state.audioEngine = AudioEngine;
        state.audioEngine.init();

        console.log('[AudioEngine] Initialized successfully');
    }

    function updateAudioCoefficients(a, b, c) {
        if (state.audioEngine) {
            state.audioEngine.setCoefficients(a, b, c);
            
            if (state.audioEngine.isPlaying()) {
                state.audioEngine.playEquationSound();
            }
        }
    }

    function checkXRSupport() {
        if (!navigator.xr) {
            console.log('[XR] WebXR not supported in this browser');
            state.xrSupported = false;
            updateXRButtons(false);
            return;
        }

        console.log('[XR] Checking WebXR support...');

        Promise.all([
            navigator.xr.isSessionSupported('immersive-vr').catch(() => false),
            navigator.xr.isSessionSupported('immersive-ar').catch(() => false)
        ]).then(([vrSupported, arSupported]) => {
            state.xrSupported = vrSupported || arSupported;
            state.vrSupported = vrSupported;
            state.arSupported = arSupported;

            console.log('[XR] VR supported:', vrSupported);
            console.log('[XR] AR supported:', arSupported);

            updateXRButtons(state.xrSupported);

            if (elements.xrStatusText) {
                if (vrSupported || arSupported) {
                    elements.xrStatusText.textContent = 'WebXR支持已检测到';
                    elements.xrStatusText.className = 'supported';
                } else {
                    elements.xrStatusText.textContent = '当前设备不支持WebXR';
                    elements.xrStatusText.className = 'not-supported';
                }
            }
        }).catch((error) => {
            console.error('[XR] Error checking support:', error);
            state.xrSupported = false;
            updateXRButtons(false);
        });
    }

    function updateXRButtons(supported) {
        if (elements.vrBtn) {
            elements.vrBtn.disabled = !state.vrSupported;
        }
        if (elements.arBtn) {
            elements.arBtn.disabled = !state.arSupported;
        }
    }

    function switchRenderMode(mode) {
        if (state.renderMode === mode) return;

        console.log('[MathLabApp] Switching render mode to:', mode);
        state.renderMode = mode;

        if (elements.mode2dBtn) {
            elements.mode2dBtn.classList.toggle('active', mode === '2d');
        }
        if (elements.mode3dBtn) {
            elements.mode3dBtn.classList.toggle('active', mode === '3d');
        }

        if (mode === '2d') {
            if (elements.threeContainer) {
                elements.threeContainer.classList.add('hidden');
            }
            if (elements.functionGraph) {
                elements.functionGraph.style.display = 'block';
            }

            if (state.currentQuestion) {
                renderGraph(state.currentQuestion);
            }
        } else if (mode === '3d') {
            if (elements.functionGraph) {
                elements.functionGraph.style.display = 'none';
            }
            if (elements.threeContainer) {
                elements.threeContainer.classList.remove('hidden');
            }

            if (!state.threeEngine) {
                initThreeEngine();
            }

            if (state.currentQuestion && state.threeEngine) {
                state.threeEngine.setCoefficients(
                    state.currentQuestion.a,
                    state.currentQuestion.b,
                    state.currentQuestion.c
                );
            }
        }
    }

    function updateEquationLatex(a, b, c) {
        if (!elements.mathEquation) return;

        let latex = '';
        
        if (Math.abs(a - 1) < 0.0001) {
            latex += 'x^2';
        } else if (Math.abs(a + 1) < 0.0001) {
            latex += '-x^2';
        } else {
            latex += `${a.toFixed(1)}x^2`;
        }

        if (Math.abs(b) > 0.0001) {
            if (b > 0) {
                latex += ' + ';
            } else {
                latex += ' - ';
            }
            
            if (Math.abs(Math.abs(b) - 1) < 0.0001) {
                latex += 'x';
            } else {
                latex += `${Math.abs(b).toFixed(1)}x`;
            }
        }

        if (Math.abs(c) > 0.0001) {
            if (c > 0) {
                latex += ' + ';
            } else {
                latex += ' - ';
            }
            latex += `${Math.abs(c).toFixed(1)}`;
        }

        latex += ' = 0';

        renderMathWithMathJax(elements.mathEquation, latex);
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

        if (elements.mode2dBtn) {
            elements.mode2dBtn.addEventListener('click', () => switchRenderMode('2d'));
        }
        if (elements.mode3dBtn) {
            elements.mode3dBtn.addEventListener('click', () => switchRenderMode('3d'));
        }

        if (elements.vrBtn) {
            elements.vrBtn.addEventListener('click', startVR);
        }
        if (elements.arBtn) {
            elements.arBtn.addEventListener('click', startAR);
        }

        if (elements.audioPlayBtn) {
            elements.audioPlayBtn.addEventListener('click', toggleAudioPlay);
        }
        if (elements.volumeBtn) {
            elements.volumeBtn.addEventListener('click', toggleAudioPanel);
        }

        if (elements.volumeSlider) {
            elements.volumeSlider.addEventListener('input', (e) => {
                const value = e.target.value / 100;
                if (state.audioEngine) {
                    state.audioEngine.setVolume(value);
                }
                if (elements.volumeValue) {
                    elements.volumeValue.textContent = `${e.target.value}%`;
                }
            });
        }
    }

    function startVR() {
        if (!state.threeEngine || !state.vrSupported) {
            console.warn('[VR] VR not supported or ThreeEngine not initialized');
            return;
        }

        state.threeEngine.startXR('immersive-vr').then((success) => {
            if (success) {
                console.log('[VR] VR session started');
                state.renderMode = 'vr';
                if (state.audioEngine) {
                    state.audioEngine.playNote(880, 0.2, 'sine');
                }
            } else {
                console.error('[VR] Failed to start VR session');
            }
        });
    }

    function startAR() {
        if (!state.threeEngine || !state.arSupported) {
            console.warn('[AR] AR not supported or ThreeEngine not initialized');
            return;
        }

        state.threeEngine.startXR('immersive-ar').then((success) => {
            if (success) {
                console.log('[AR] AR session started');
                state.renderMode = 'ar';
                if (state.audioEngine) {
                    state.audioEngine.playNote(880, 0.2, 'sine');
                }
            } else {
                console.error('[AR] Failed to start AR session');
            }
        });
    }

    function toggleAudioPlay() {
        if (!state.audioEngine) {
            console.warn('[Audio] AudioEngine not initialized');
            initAudioEngine();
            if (!state.audioEngine) return;
        }

        if (state.currentQuestion) {
            state.audioEngine.setCoefficients(
                state.currentQuestion.a,
                state.currentQuestion.b,
                state.currentQuestion.c
            );
        }

        state.audioEngine.togglePlay();

        if (elements.audioPlayBtn) {
            if (state.audioEngine.isPlaying()) {
                elements.audioPlayBtn.textContent = '🔇';
                elements.audioPlayBtn.title = '停止播放';
            } else {
                elements.audioPlayBtn.textContent = '🔊';
                elements.audioPlayBtn.title = '播放方程声音';
            }
        }

        updateAudioDescription();
    }

    function toggleAudioPanel() {
        if (elements.audioInfoPanel) {
            elements.audioInfoPanel.classList.toggle('hidden');
            if (!elements.audioInfoPanel.classList.contains('hidden')) {
                updateAudioDescription();
            }
        }
    }

    function updateAudioDescription() {
        if (!state.audioEngine) return;

        const description = state.audioEngine.getEquationDescription();
        if (elements.audioDescription) {
            elements.audioDescription.textContent = description;
        }

        if (state.currentQuestion) {
            const a = state.currentQuestion.a;
            const b = state.currentQuestion.b;
            const c = state.currentQuestion.c;

            if (elements.audioAMapping) {
                const baseFreq = mapCoefficientToFrequency(a);
                elements.audioAMapping.textContent = `基音: ${baseFreq.toFixed(0)}Hz`;
            }
            if (elements.audioBMapping) {
                const vibrato = Math.abs(b) / 20;
                elements.audioBMapping.textContent = `颤音: ${(vibrato * 100).toFixed(0)}%`;
            }
            if (elements.audioCMapping) {
                const filter = 1000 + ((c + 50) / 100) * 4000;
                elements.audioCMapping.textContent = `滤波: ${filter.toFixed(0)}Hz`;
            }
            if (elements.audioDeltaMapping) {
                const delta = b * b - 4 * a * c;
                let harmony = '和谐';
                if (delta < 0) harmony = '神秘';
                else if (Math.abs(delta) < 0.001) harmony = '统一';
                elements.audioDeltaMapping.textContent = `音色: ${harmony}`;
            }
        }
    }

    function mapCoefficientToFrequency(a) {
        const aAbs = Math.abs(a);
        const clampedA = Math.max(0.1, Math.min(10, aAbs));
        const minFreq = 80;
        const maxFreq = 880;
        return minFreq + (Math.log(clampedA) / Math.log(10)) * (maxFreq - minFreq);
    }

    function navigateQuestion(direction) {
        const newIndex = state.questionIndex + direction;
        if (newIndex >= 0) {
            state.questionIndex = newIndex;
            saveStateToStorage();
            loadQuestion(newIndex);
        }
    }

    function loadQuestion(questionIndex) {
        showLoading(true);
        hideResult();
        clearInputs();
        
        if (state.socket && state.socket.connected) {
            WebSocketManager.emit('get_question', {
                user_id: state.userId,
                question_index: questionIndex
            });
        } else {
            fetchQuestionHTTP(questionIndex);
        }
    }

    async function fetchQuestionHTTP(questionIndex) {
        try {
            const response = await fetch('/api/get_question', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    user_id: state.userId,
                    question_index: questionIndex
                })
            });

            const data = await response.json();
            showLoading(false);

            if (data.success) {
                handleQuestionData(data);
            } else {
                showMessage(data.message || '加载题目失败');
            }
        } catch (error) {
            showLoading(false);
            console.error('Error loading question:', error);
            showMessage('网络错误，请重试');
        }
    }

    function handleQuestionData(data) {
        state.currentQuestion = data.question;
        state.startTime = data.start_time;
        
        console.log('Question loaded:', {
            equation_latex: data.question.equation_latex,
            real_roots: data.question.real_roots,
            optimal_view: data.question.optimal_view
        });
        
        updateQuestionDisplay(data.question);
        updateQuestionCounter();
        updateNavigationButtons();
        
        if (state.renderMode === '2d') {
            if (data.question.optimal_view) {
                renderGraphWithOptimalView(data.question);
            } else {
                renderGraph(data.question);
            }
        } else if (state.renderMode === '3d' && state.threeEngine) {
            state.threeEngine.setCoefficients(
                data.question.a,
                data.question.b,
                data.question.c
            );
            if (data.question.optimal_view) {
                state.threeEngine.setView(
                    data.question.optimal_view.x_min,
                    data.question.optimal_view.x_max,
                    data.question.optimal_view.y_min,
                    data.question.optimal_view.y_max
                );
            }
        }
        
        if (state.audioEngine) {
            state.audioEngine.setCoefficients(
                data.question.a,
                data.question.b,
                data.question.c
            );
        }
        
        startTimer();
        showLoading(false);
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

    function renderGraph(question) {
        if (CONFIG.USE_CANVAS_ENGINE && state.canvasEngine) {
            renderGraphWithCanvasEngine(question);
            return;
        }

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
            const y = a * x * x + b * x + c;
            xPoints.push(x);
            yPoints.push(y);
        }

        const allY = yPoints.concat([0]);
        state.yMin = Math.min(...allY) - 5;
        state.yMax = Math.max(...allY) + 5;

        createChart(a, b, c, xPoints, yPoints, realRoots);
    }

    function renderGraphWithCanvasEngine(question) {
        if (!state.canvasEngine) return;

        const a = question.a;
        const b = question.b;
        const c = question.c;
        const realRoots = question.real_roots || [];

        state.canvasEngine.setCoefficients(a, b, c);
        state.canvasEngine.setRealRoots(realRoots);

        if (question.optimal_view) {
            state.canvasEngine.setView(
                question.optimal_view.x_min,
                question.optimal_view.x_max,
                question.optimal_view.y_min,
                question.optimal_view.y_max
            );

            if (question.optimal_view.mode) {
                state.canvasEngine.setViewMode(question.optimal_view.mode, {
                    logScaleFactor: question.optimal_view.log_scale_factor,
                    isLargeCoefficient: question.optimal_view.difficulty_info?.is_large_coefficient,
                    difficultyInfo: question.optimal_view.difficulty_info
                });
            }
        } else {
            state.canvasEngine.recalculateOptimalView();
        }

        if (question.graph_points && question.graph_points.length > 0) {
            state.canvasEngine.setPrecomputedPoints(question.graph_points);
        }

        const userRoots = [
            elements.answerX1?.value ? parseFloat(elements.answerX1.value) : null,
            elements.answerX2?.value ? parseFloat(elements.answerX2.value) : null
        ];
        state.canvasEngine.setUserRoots(userRoots);

        state.canvasEngine.render();
    }

    function renderGraphWithOptimalView(question) {
        if (CONFIG.USE_CANVAS_ENGINE && state.canvasEngine) {
            renderGraphWithCanvasEngine(question);
            return;
        }

        const ctx = document.getElementById('function-graph');
        if (!ctx) return;

        const a = question.a;
        const b = question.b;
        const c = question.c;
        const realRoots = question.real_roots || [];
        
        const optimalView = question.optimal_view;
        state.xMin = optimalView.x_min;
        state.xMax = optimalView.x_max;
        state.yMin = optimalView.y_min;
        state.yMax = optimalView.y_max;

        let xPoints, yPoints;
        if (question.graph_points && question.graph_points.length > 0) {
            xPoints = question.graph_points.map(p => p.x);
            yPoints = question.graph_points.map(p => p.y);
        } else {
            xPoints = [];
            yPoints = [];
            const step = (state.xMax - state.xMin) / 200;
            for (let x = state.xMin; x <= state.xMax; x += step) {
                const y = a * x * x + b * x + c;
                xPoints.push(x);
                yPoints.push(y);
            }
        }

        createChart(a, b, c, xPoints, yPoints, realRoots);
    }

    function createChart(a, b, c, xPoints, yPoints, realRoots) {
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

        if (realRoots && realRoots.length > 0) {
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

        const ctx = document.getElementById('function-graph');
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
                    legend: { display: false },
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

    function updateGraphView(data) {
        if (CONFIG.USE_CANVAS_ENGINE && state.canvasEngine) {
            if (data.optimal_view) {
                state.canvasEngine.setView(
                    data.optimal_view.x_min,
                    data.optimal_view.x_max,
                    data.optimal_view.y_min,
                    data.optimal_view.y_max
                );
            }
            state.canvasEngine.render();
            return;
        }

        if (!state.chart || !state.currentQuestion) return;
        
        if (data.optimal_view) {
            state.chart.options.scales.x.min = data.optimal_view.x_min;
            state.chart.options.scales.x.max = data.optimal_view.x_max;
            state.chart.options.scales.y.min = data.optimal_view.y_min;
            state.chart.options.scales.y.max = data.optimal_view.y_max;
        }
        
        if (data.graph_points) {
            state.chart.data.datasets[0].data = data.graph_points;
        }
        
        state.chart.update('active');
    }

    function updateUserMarkersRealTime() {
        if (CONFIG.USE_CANVAS_ENGINE && state.canvasEngine) {
            const x1 = elements.answerX1?.value ? parseFloat(elements.answerX1.value) : null;
            const x2 = elements.answerX2?.value ? parseFloat(elements.answerX2.value) : null;
            state.canvasEngine.setUserRoots([x1, x2]);
            state.canvasEngine.render();
            return;
        }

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
                animation: { duration: 200 }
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
        if (CONFIG.USE_CANVAS_ENGINE && state.canvasEngine) {
            const x1 = userAnswers.x1 !== null ? userAnswers.x1 : null;
            const x2 = userAnswers.x2 !== null ? userAnswers.x2 : null;
            state.canvasEngine.setUserRoots([x1, x2]);
            state.canvasEngine.render();
            return;
        }

        if (!state.chart || !state.currentQuestion) return;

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
        if (CONFIG.USE_CANVAS_ENGINE && state.canvasEngine) {
            const canvasState = state.canvasEngine.getState();
            const centerX = (canvasState.xMin + canvasState.xMax) / 2;
            const centerY = (canvasState.yMin + canvasState.yMax) / 2;
            const xRange = (canvasState.xMax - canvasState.xMin);
            const yRange = (canvasState.yMax - canvasState.yMin);
            
            const factor = delta > 0 ? 0.8 : 1.2;
            const newXRange = xRange * factor;
            const newYRange = yRange * factor;
            
            state.canvasEngine.setView(
                centerX - newXRange / 2,
                centerX + newXRange / 2,
                centerY - newYRange / 2,
                centerY + newYRange / 2
            );
            state.canvasEngine.render();
            speak(delta > 0 ? '放大视图' : '缩小视图');
            return;
        }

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
        speak(delta > 0 ? '放大视图' : '缩小视图');
    }

    function resetView() {
        if (CONFIG.USE_CANVAS_ENGINE && state.canvasEngine) {
            state.canvasEngine.recalculateOptimalView();
            state.canvasEngine.render();
            speak('视图已重置');
            return;
        }

        if (!state.chart || !state.currentQuestion) return;
        
        if (state.socket && state.socket.connected) {
            WebSocketManager.emit('calculate_optimal_view', {
                a: state.currentQuestion.a,
                b: state.currentQuestion.b,
                c: state.currentQuestion.c
            });
        }
        
        renderGraph(state.currentQuestion);
        speak('视图已重置');
    }

    function submitAnswer() {
        if (!state.currentQuestion) return;

        stopTimer();

        const answerX1 = elements.answerX1?.value;
        const answerX2 = elements.answerX2?.value;

        showLoading(true);

        if (state.socket && state.socket.connected) {
            WebSocketManager.emit('submit_answer', {
                user_id: state.userId,
                question_index: state.questionIndex,
                answer_x1: answerX1,
                answer_x2: answerX2,
                start_time: state.startTime
            });
        } else {
            submitAnswerHTTP(answerX1, answerX2);
        }
    }

    async function submitAnswerHTTP(answerX1, answerX2) {
        try {
            const response = await fetch('/api/submit_answer', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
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
                handleAnswerResult(data);
            } else {
                showMessage(data.message || '提交失败');
            }
        } catch (error) {
            showLoading(false);
            console.error('Error submitting answer:', error);
            showMessage('网络错误，请重试');
        }
    }

    function handleAnswerResult(data) {
        const userAnswers = {
            x1: elements.answerX1?.value ? parseFloat(elements.answerX1.value) : null,
            x2: elements.answerX2?.value ? parseFloat(elements.answerX2.value) : null
        };
        showResult(data, userAnswers);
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
            speak('答案正确！太棒了！');
        } else if (data.partial_correct) {
            headerClass = 'partial';
            icon = '◐';
            title = '部分正确';
            speak('部分正确，继续加油！');
        } else {
            speak('答案错误，再试试看吧！');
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
            if (state.socket && state.socket.connected) {
                WebSocketManager.emit('get_user_stats', { user_id: state.userId });
            } else {
                loadStatsHTTP();
            }
            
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

    async function loadStatsHTTP() {
        try {
            const response = await fetch(`/api/user_stats?user_id=${encodeURIComponent(state.userId)}`);
            const data = await response.json();
            handleStatsData(data);
        } catch (error) {
            console.error('Error loading stats:', error);
        }
    }

    function handleStatsData(data) {
        if (!data.success) return;
        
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

    function handleVoiceParsed(data) {
        const parsed = data.parsed;
        if (!parsed) return;
        
        console.log('Voice command parsed:', parsed);
        
        switch (parsed.type) {
            case 'set_root':
                if (parsed.value !== null) {
                    if (parsed.root_index === 0 && elements.answerX1) {
                        elements.answerX1.value = parsed.value;
                        elements.answerX1.dispatchEvent(new Event('input'));
                        speak(`x1已设置为 ${parsed.value}`);
                    } else if (parsed.root_index === 1 && elements.answerX2) {
                        elements.answerX2.value = parsed.value;
                        elements.answerX2.dispatchEvent(new Event('input'));
                        speak(`x2已设置为 ${parsed.value}`);
                    }
                }
                break;
                
            case 'set_roots':
                if (parsed.roots && parsed.roots.length > 0) {
                    if (elements.answerX1) {
                        elements.answerX1.value = parsed.roots[0];
                        elements.answerX1.dispatchEvent(new Event('input'));
                    }
                    if (parsed.roots.length > 1 && elements.answerX2) {
                        elements.answerX2.value = parsed.roots[1];
                        elements.answerX2.dispatchEvent(new Event('input'));
                    }
                }
                break;
                
            case 'submit':
                speak('正在提交答案');
                if (elements.submitBtn) elements.submitBtn.click();
                break;
                
            case 'reveal':
                speak('正在显示答案');
                if (elements.revealBtn) elements.revealBtn.click();
                break;
                
            case 'next':
                speak('下一题');
                if (elements.nextBtn) elements.nextBtn.click();
                break;
                
            case 'prev':
                speak('上一题');
                if (elements.prevBtn) elements.prevBtn.click();
                break;
                
            case 'stats':
                speak('查看统计数据');
                if (elements.statsBtn) elements.statsBtn.click();
                break;
                
            case 'zoom_in':
                speak('放大视图');
                if (elements.zoomInBtn) elements.zoomInBtn.click();
                break;
                
            case 'zoom_out':
                speak('缩小视图');
                if (elements.zoomOutBtn) elements.zoomOutBtn.click();
                break;
                
            case 'reset':
                speak('重置视图');
                if (elements.resetViewBtn) elements.resetViewBtn.click();
                break;
                
            case 'question':
                if (state.socket && state.socket.connected) {
                    WebSocketManager.emit('ai_question', {
                        user_id: state.userId,
                        question: data.transcript || parsed.text,
                        current_question: state.currentQuestion
                    });
                } else {
                    const answer = getAIAnswer(data.transcript || parsed.text);
                    showAIConversation(data.transcript || parsed.text, answer);
                    speak(answer);
                }
                break;
        }
    }

    function handleAIResponse(data) {
        if (data.success) {
            showAIConversation(data.question, data.answer);
            speak(data.answer);
        }
    }

    function getAIAnswer(question) {
        const knowledge = {
            '开口向上': '当一元二次方程的二次项系数 a > 0 时，抛物线开口向上。',
            '开口向下': '当一元二次方程的二次项系数 a < 0 时，抛物线开口向下。',
            '判别式': '判别式 Δ = b² - 4ac 决定了方程根的情况。',
            '顶点': '抛物线的顶点坐标是 x = -b/(2a)。',
            '韦达定理': '韦达定理：x₁ + x₂ = -b/a，x₁ × x₂ = c/a。'
        };
        
        for (let key in knowledge) {
            if (question.toLowerCase().includes(key.toLowerCase())) {
                return knowledge[key];
            }
        }
        
        return '这是一个很好的问题！我是一个AI数学助教，可以回答关于一元二次方程的问题。';
    }

    function showAIConversation(question, answer) {
        if (!elements.aiConversationBody) return;
        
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
    }

    function handleDragUpdate(data) {
        if (!state.chart) return;
        
        if (data.optimal_view) {
            state.chart.options.scales.x.min = data.optimal_view.x_min;
            state.chart.options.scales.x.max = data.optimal_view.x_max;
            state.chart.options.scales.y.min = data.optimal_view.y_min;
            state.chart.options.scales.y.max = data.optimal_view.y_max;
        }
        
        if (data.graph_points) {
            state.chart.data.datasets[0].data = data.graph_points;
        }
        
        state.currentQuestion.a = data.a;
        state.currentQuestion.b = data.b;
        state.currentQuestion.c = data.c;
        
        if (elements.coefficients) {
            elements.coefficients.textContent = `a=${data.a}, b=${data.b}, c=${data.c}`;
        }
        
        state.chart.update('active');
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

    function handleCognitiveStateUpdate(data) {
        if (!data.success) return;

        const prevState = state.cognitiveState;
        const prevAttention = state.attentionScore;
        const prevConfusion = state.confusionScore;

        if (data.attention_score !== undefined) {
            state.attentionScore = data.attention_score;
        }
        if (data.confusion_score !== undefined) {
            state.confusionScore = data.confusion_score;
        }
        if (data.cognitive_state) {
            state.cognitiveState = data.cognitive_state;
        }

        state.bciHistory.push({
            timestamp: Date.now(),
            attention: state.attentionScore,
            confusion: state.confusionScore,
            state: state.cognitiveState
        });

        if (state.bciHistory.length > 100) {
            state.bciHistory.shift();
        }

        if (state.renderMode === '3d' && state.threeEngine) {
            state.threeEngine.updateBCIData({
                attention_score: state.attentionScore,
                confusion_score: state.confusionScore,
                cognitive_state: state.cognitiveState
            });
        }

        if (state.cognitiveState !== prevState) {
            console.log(`[BCI] Cognitive state changed: ${prevState} -> ${state.cognitiveState}`);
            checkForRecommendations();
        }

        updateBCIUI();
    }

    function handleSmartRecommendation(data) {
        if (!data.recommendation) return;

        console.log('[BCI] Smart recommendation:', data);
        state.recommendationActive = true;

        if (state.renderMode === '3d' && state.threeEngine) {
            state.threeEngine.showRecommendation(data);
        }

        showRecommendationMessage(data);
    }

    function handleHeatmapData(data) {
        if (!data.success) return;

        console.log('[BCI] Heatmap data received:', data);

        if (state.renderMode === '3d' && state.threeEngine && data.heatmap) {
            data.heatmap.forEach(point => {
                state.threeEngine.addHeatmapPoint(
                    point.x,
                    point.y,
                    point.attention_density || 0,
                    point.confusion_density || 0,
                    point.dwell_time || 0.1
                );
            });
        }
    }

    function handleBCIStatus(data) {
        console.log('[BCI] Status update:', data);
        updateBCIUI();
    }

    function checkForRecommendations() {
        if (state.cognitiveState === 'confused' || state.cognitiveState === 'high_load') {
            const discriminant = state.currentQuestion.b * state.currentQuestion.b - 
                                4 * state.currentQuestion.a * state.currentQuestion.c;

            if (discriminant < 0 && state.confusionScore > 0.3) {
                if (state.socket && state.socket.connected) {
                    WebSocketManager.emit('get_recommendation', {
                        user_id: state.userId,
                        a: state.currentQuestion.a,
                        b: state.currentQuestion.b,
                        c: state.currentQuestion.c,
                        discriminant: discriminant,
                        cognitive_state: state.cognitiveState,
                        attention_score: state.attentionScore,
                        confusion_score: state.confusionScore
                    });
                }
            }
        }
    }

    function showRecommendationMessage(data) {
        const type = data.recommendation;
        const description = data.description;

        let message = '';
        switch (type) {
            case 'show_riemann_surface':
                message = '检测到您在复数根概念上有困惑，已显示黎曼曲面辅助理解';
                break;
            case 'highlight_vertex':
                message = '注意观察抛物线的顶点位置';
                break;
            case 'animate_asymptotic':
                message = '观察系数变化对抛物线的影响';
                break;
            case 'step_by_step_guidance':
                message = '建议：先计算判别式，再确定根的类型';
                break;
            case 'simplify_problem':
                message = '建议从更简单的题目开始练习';
                break;
            default:
                message = description || '智能提示已激活';
        }

        console.log('[BCI] Recommendation:', message);
    }

    function updateBCIUI() {
        console.log(`[BCI] Attention: ${Math.round(state.attentionScore * 100)}%, Confusion: ${Math.round(state.confusionScore * 100)}%, State: ${state.cognitiveState}`);
    }

    const QuestionDifficultyAnalyzer = {
        getDiscriminantDifficulty(discriminant) {
            if (discriminant < -1e-10) {
                return {
                    confusion_base: 0.7,
                    attention_base: 0.35,
                    description: '复数根 - 高认知负荷'
                };
            } else if (Math.abs(discriminant) < 1e-10) {
                return {
                    confusion_base: 0.35,
                    attention_base: 0.55,
                    description: '重根 - 中等认知负荷'
                };
            } else {
                return {
                    confusion_base: 0.15,
                    attention_base: 0.75,
                    description: '实根 - 低认知负荷'
                };
            }
        },

        getCoefficientDifficulty(a, b, c) {
            let difficulty = 0;

            const a_abs = Math.abs(a);
            const b_abs = Math.abs(b);
            const c_abs = Math.abs(c);

            if (a_abs > 20) {
                difficulty += 0.35;
            } else if (a_abs > 10) {
                difficulty += 0.25;
            } else if (a_abs > 5) {
                difficulty += 0.15;
            } else if (a_abs < 0.5) {
                difficulty += 0.10;
            }

            if (b_abs > 20) {
                difficulty += 0.25;
            } else if (b_abs > 10) {
                difficulty += 0.15;
            }

            if (c_abs > 20) {
                difficulty += 0.20;
            } else if (c_abs > 10) {
                difficulty += 0.10;
            }

            const isAInteger = Math.abs(a - Math.round(a)) < 1e-10;
            const isBInteger = Math.abs(b - Math.round(b)) < 1e-10;
            const isCInteger = Math.abs(c - Math.round(c)) < 1e-10;

            if (!isAInteger) difficulty += 0.10;
            if (!isBInteger) difficulty += 0.08;
            if (!isCInteger) difficulty += 0.06;

            if (a < 0) difficulty += 0.05;

            return {
                difficulty: Math.min(1.0, difficulty),
                coefficient_magnitude: a_abs + b_abs + c_abs,
                is_large_coefficient: a_abs > 10 || b_abs > 20 || c_abs > 30
            };
        },

        calculateEEGBands(attention, confusion, cognitiveLoad) {
            const beta = 0.15 + attention * 0.55;
            const alpha = 0.20 + confusion * 0.45;
            const theta = 0.10 + confusion * 0.40 + cognitiveLoad * 0.25;
            const gamma = 0.05 + attention * 0.20;
            const delta = 0.10 + (1 - attention) * 0.15;

            const total = alpha + beta + theta + delta + gamma;

            return {
                alpha: alpha / total,
                beta: beta / total,
                theta: theta / total,
                delta: delta / total,
                gamma: gamma / total
            };
        }
    };

    const BCISimulator = {
        isRunning: false,
        intervalId: null,
        tickCount: 0,

        questionStartTime: null,
        errorCount: 0,
        retryCount: 0,
        interactionDensity: 0,
        lastInteractionTime: null,

        start() {
            if (this.isRunning) return;

            this.isRunning = true;
            state.bciSimulation = true;
            state.bciActive = true;
            this.tickCount = 0;

            this.questionStartTime = Date.now();
            this.errorCount = 0;
            this.retryCount = 0;

            console.log('[BCI] Physics-based simulation started');

            this.intervalId = setInterval(() => {
                this.generateAndSendData();
            }, 1000);
        },

        stop() {
            if (!this.isRunning) return;

            this.isRunning = false;
            state.bciSimulation = false;

            if (this.intervalId) {
                clearInterval(this.intervalId);
                this.intervalId = null;
            }

            console.log('[BCI] Simulation stopped');
        },

        resetForNewQuestion() {
            this.questionStartTime = Date.now();
            this.errorCount = 0;
            this.retryCount = 0;
            this.interactionDensity = 0;
        },

        recordError() {
            this.errorCount++;
        },

        recordRetry() {
            this.retryCount++;
        },

        recordInteraction() {
            const now = Date.now();
            if (this.lastInteractionTime) {
                const timeDiff = (now - this.lastInteractionTime) / 1000;
                if (timeDiff < 2) {
                    this.interactionDensity += 0.1;
                }
            }
            this.lastInteractionTime = now;
        },

        generateAndSendData() {
            this.tickCount++;

            const a = state.currentQuestion.a;
            const b = state.currentQuestion.b;
            const c = state.currentQuestion.c;
            const discriminant = b * b - 4 * a * c;

            const discDifficulty = QuestionDifficultyAnalyzer.getDiscriminantDifficulty(discriminant);
            const coeffDifficulty = QuestionDifficultyAnalyzer.getCoefficientDifficulty(a, b, c);

            const timeOnQuestion = (Date.now() - this.questionStartTime) / 1000;
            const timeFactor = Math.min(1.0, timeOnQuestion / 60);

            let baseAttention = discDifficulty.attention_base;
            let baseConfusion = discDifficulty.confusion_base;

            baseConfusion += coeffDifficulty.difficulty * 0.6;

            if (timeFactor > 0.7) {
                baseConfusion += 0.15;
                baseAttention -= 0.10;
            }

            const errorFactor = Math.min(0.3, this.errorCount * 0.1);
            baseConfusion += errorFactor;
            baseAttention -= errorFactor * 0.5;

            const retryFactor = Math.min(0.2, this.retryCount * 0.07);
            baseConfusion += retryFactor;

            const interactionFactor = Math.min(0.15, this.interactionDensity);
            baseConfusion += interactionFactor * 0.5;
            baseAttention -= interactionFactor * 0.3;

            const attention = Math.max(0.05, Math.min(0.95, baseAttention));
            const confusion = Math.max(0.0, Math.min(1.0, baseConfusion));

            const cognitiveLoad = confusion * 0.6 + (1 - attention) * 0.3 + coeffDifficulty.difficulty * 0.1;
            const engagement = attention * 0.7 + (1 - confusion) * 0.2;

            const eegBands = QuestionDifficultyAnalyzer.calculateEEGBands(attention, confusion, cognitiveLoad);

            const cognitiveState = this.detectState(attention, confusion, cognitiveLoad);

            const data = {
                user_id: state.userId,
                device_type: 'physics_simulator',
                timestamp: Date.now(),
                question_index: state.questionIndex,
                a: a,
                b: b,
                c: c,
                discriminant: discriminant,
                alpha: eegBands.alpha,
                beta: eegBands.beta,
                theta: eegBands.theta,
                delta: eegBands.delta,
                gamma: eegBands.gamma,
                attention_score: attention,
                confusion_score: confusion,
                cognitive_load: Math.min(1.0, cognitiveLoad),
                engagement: Math.min(1.0, engagement),
                difficulty_analysis: {
                    discriminant_difficulty: discDifficulty.description,
                    coefficient_difficulty: coeffDifficulty.difficulty,
                    is_large_coefficient: coeffDifficulty.is_large_coefficient,
                    time_on_question: timeOnQuestion,
                    error_count: this.errorCount,
                    retry_count: this.retryCount
                }
            };

            if (state.socket && state.socket.connected) {
                WebSocketManager.emit('bci_data', data);
            }

            handleCognitiveStateUpdate({
                success: true,
                attention_score: attention,
                confusion_score: confusion,
                cognitive_load: Math.min(1.0, cognitiveLoad),
                engagement: Math.min(1.0, engagement),
                cognitive_state: cognitiveState,
                difficulty_analysis: data.difficulty_analysis
            });

            if (this.tickCount % 10 === 0) {
                console.log('[BCI] Physics-based data:', {
                    attention: Math.round(attention * 100) + '%',
                    confusion: Math.round(confusion * 100) + '%',
                    state: cognitiveState,
                    discType: discDifficulty.description,
                    coeffDiff: Math.round(coeffDifficulty.difficulty * 100) + '%'
                });
            }
        },

        detectState(attention, confusion, cognitiveLoad) {
            if (confusion > 0.55 && attention < 0.45) {
                return 'confused';
            }

            if (cognitiveLoad > 0.65 && attention > 0.5) {
                return 'high_load';
            }

            if (attention > 0.7 && confusion < 0.3) {
                return 'focused';
            }

            if (attention < 0.35 && confusion < 0.25) {
                return 'distracted';
            }

            return 'neutral';
        },

        toggle() {
            if (this.isRunning) {
                this.stop();
                return false;
            } else {
                this.start();
                return true;
            }
        }
    };

    function toggleBCISimulation() {
        return BCISimulator.toggle();
    }

    function sendInteractionRecord(x, y, interactionType, duration = 0.1, target = null) {
        if (state.socket && state.socket.connected) {
            WebSocketManager.emit('interaction_record', {
                user_id: state.userId,
                x: x,
                y: y,
                interaction_type: interactionType,
                duration: duration,
                target: target,
                question_index: state.questionIndex,
                a: state.currentQuestion.a,
                b: state.currentQuestion.b,
                c: state.currentQuestion.c,
                timestamp: Date.now()
            });
        }

        if (state.renderMode === '3d' && state.threeEngine) {
            state.threeEngine.recordInteraction(x, y, interactionType, duration, target);
        }
    }

    function requestHeatmap() {
        if (state.socket && state.socket.connected) {
            WebSocketManager.emit('get_heatmap', {
                user_id: state.userId,
                recent_only: true,
                limit: 50
            });
        }
    }

    function toggleHeatmap() {
        if (!state.threeEngine) return false;

        if (state.showHeatmap) {
            state.threeEngine.hideHeatmap();
            state.showHeatmap = false;
            return false;
        } else {
            requestHeatmap();
            state.threeEngine.showHeatmap();
            state.showHeatmap = true;
            return true;
        }
    }

    function toggleRiemannSurface() {
        if (!state.threeEngine) return false;

        const discriminant = state.currentQuestion.b * state.currentQuestion.b - 
                            4 * state.currentQuestion.a * state.currentQuestion.c;

        if (discriminant >= 0) {
            console.log('[BCI] No complex roots to visualize');
            return false;
        }

        if (state.showRiemannSurface) {
            state.threeEngine.hideRiemannSurface();
            state.showRiemannSurface = false;
            return false;
        } else {
            state.threeEngine.showRiemannSurface();
            state.showRiemannSurface = true;
            return true;
        }
    }

    return {
        init: init,
        renderMath: renderMathWithMathJax,
        speak: speak,
        socket: WebSocketManager,
        toggleBCISimulation: toggleBCISimulation,
        sendInteractionRecord: sendInteractionRecord,
        toggleHeatmap: toggleHeatmap,
        toggleRiemannSurface: toggleRiemannSurface,
        getBCIState: function() {
            return {
                active: state.bciActive,
                simulation: state.bciSimulation,
                attention: state.attentionScore,
                confusion: state.confusionScore,
                cognitiveState: state.cognitiveState
            };
        }
    };

})();

document.addEventListener('DOMContentLoaded', function() {
    MathLabApp.init();
});
