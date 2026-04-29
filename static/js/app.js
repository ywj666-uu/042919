let currentUser = null;
let startTime = null;
let timerInterval = null;

const userIdInput = document.getElementById('user-id');
const startBtn = document.getElementById('start-btn');
const questionSection = document.getElementById('question-section');
const questionDisplay = document.getElementById('question-display');
const userAnswerInput = document.getElementById('user-answer');
const submitBtn = document.getElementById('submit-btn');
const statsBtn = document.getElementById('stats-btn');
const resultSection = document.getElementById('result-section');
const resultCard = document.getElementById('result-card');
const resultHeader = document.getElementById('result-header');
const resultBody = document.getElementById('result-body');
const statsSection = document.getElementById('stats-section');
const statsBody = document.getElementById('stats-body');
const historySection = document.getElementById('history-section');
const historyBody = document.getElementById('history-body');
const timerDisplay = document.getElementById('timer');

document.addEventListener('DOMContentLoaded', function() {
    startBtn.addEventListener('click', startQuiz);
    submitBtn.addEventListener('click', submitAnswer);
    statsBtn.addEventListener('click', showStats);
    
    userIdInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            startQuiz();
        }
    });
    
    userAnswerInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            submitAnswer();
        }
    });
});

function startTimer() {
    startTime = Date.now();
    timerInterval = setInterval(function() {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        timerDisplay.textContent = `用时: ${elapsed}秒`;
    }, 1000);
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

function startQuiz() {
    const userId = userIdInput.value.trim();
    
    if (!userId) {
        showMessage('请输入用户ID', 'error');
        return;
    }
    
    currentUser = userId;
    fetchQuestion(userId);
}

async function fetchQuestion(userId) {
    showLoading(true);
    
    try {
        const response = await fetch('/api/get_question', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ user_id: userId })
        });
        
        const data = await response.json();
        showLoading(false);
        
        if (data.success) {
            displayQuestion(data);
            startTimer();
        } else {
            showMessage(data.message, 'error');
        }
    } catch (error) {
        showLoading(false);
        showMessage('获取题目失败，请重试', 'error');
        console.error('Error:', error);
    }
}

function displayQuestion(data) {
    questionDisplay.textContent = data.question;
    userAnswerInput.value = '';
    questionSection.classList.remove('hidden');
    resultSection.classList.add('hidden');
    statsSection.classList.add('hidden');
    historySection.classList.add('hidden');
    questionSection.classList.add('animate-in');
}

async function submitAnswer() {
    if (!currentUser) {
        showMessage('请先输入用户ID', 'error');
        return;
    }
    
    const answer = userAnswerInput.value.trim();
    
    if (!answer) {
        showMessage('请输入答案', 'error');
        return;
    }
    
    stopTimer();
    showLoading(true);
    
    const currentStartTime = startTime ? startTime / 1000 : null;
    
    try {
        const response = await fetch('/api/submit_answer', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                user_id: currentUser,
                answer: answer,
                start_time: currentStartTime
            })
        });
        
        const data = await response.json();
        showLoading(false);
        
        if (data.success) {
            displayResult(data);
        } else {
            showMessage(data.message, 'error');
        }
    } catch (error) {
        showLoading(false);
        showMessage('提交答案失败，请重试', 'error');
        console.error('Error:', error);
    }
}

function displayResult(data) {
    resultSection.classList.remove('hidden');
    resultSection.classList.add('animate-in');
    
    if (data.is_correct) {
        resultHeader.className = 'card-header result-correct';
        resultHeader.textContent = '✓ 答案正确！';
    } else {
        resultHeader.className = 'card-header result-incorrect';
        resultHeader.textContent = '✗ 答案错误';
    }
    
    let html = `<p><strong>您的答案：</strong>${userAnswerInput.value}</p>`;
    html += `<p><strong>正确答案：</strong>${data.correct_answer}</p>`;
    html += `<p><strong>判分结果：</strong>${data.message}</p>`;
    
    if (data.time_spent !== null && data.time_spent !== undefined) {
        html += `<p><strong>用时：</strong>${data.time_spent} 秒</p>`;
    }
    
    resultBody.innerHTML = html;
    
    timerDisplay.textContent = '用时: 0秒';
}

async function showStats() {
    if (!currentUser) {
        showMessage('请先输入用户ID', 'error');
        return;
    }
    
    showLoading(true);
    
    try {
        const response = await fetch(`/api/user_stats?user_id=${encodeURIComponent(currentUser)}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            }
        });
        
        const data = await response.json();
        showLoading(false);
        
        if (data.success) {
            displayStats(data);
        } else {
            showMessage(data.message, 'error');
        }
    } catch (error) {
        showLoading(false);
        showMessage('获取统计数据失败，请重试', 'error');
        console.error('Error:', error);
    }
}

function displayStats(data) {
    statsSection.classList.remove('hidden');
    statsSection.classList.add('animate-in');
    resultSection.classList.add('hidden');
    
    let statsHtml = `
        <div class="stats-item">
            <span class="stats-label">用户ID</span>
            <span class="stats-value">${data.user_id}</span>
        </div>
        <div class="stats-item">
            <span class="stats-label">总答题次数</span>
            <span class="stats-value">${data.total_attempts} 次</span>
        </div>
        <div class="stats-item">
            <span class="stats-label">正确次数</span>
            <span class="stats-value">${data.correct_attempts} 次</span>
        </div>
        <div class="stats-item">
            <span class="stats-label">正确率</span>
            <span class="stats-value">${data.accuracy}%</span>
        </div>
        <div class="stats-item">
            <span class="stats-label">平均用时</span>
            <span class="stats-value">${data.avg_time_spent} 秒</span>
        </div>
    `;
    
    statsBody.innerHTML = statsHtml;
    
    if (data.history && data.history.length > 0) {
        historySection.classList.remove('hidden');
        historySection.classList.add('animate-in');
        
        let historyHtml = '';
        for (let item of data.history) {
            const correctClass = item.is_correct ? 'history-correct' : 'history-incorrect';
            const resultText = item.is_correct ? '✓ 正确' : '✗ 错误';
            
            historyHtml += `
                <div class="history-item ${correctClass}">
                    <div class="history-question">${item.question_text}</div>
                    <div class="history-details">您的答案: ${item.user_answer || '未作答'}</div>
                    <div class="history-details">正确答案: ${item.correct_answer}</div>
                    <div class="history-details">结果: ${resultText}</div>
                    ${item.time_spent ? `<div class="history-details">用时: ${item.time_spent} 秒</div>` : ''}
                    <div class="history-details">时间: ${item.timestamp}</div>
                </div>
            `;
        }
        
        historyBody.innerHTML = historyHtml;
    } else {
        historySection.classList.add('hidden');
    }
}

function showLoading(show) {
    const buttons = document.querySelectorAll('.btn');
    buttons.forEach(btn => {
        if (show) {
            btn.classList.add('loading');
            btn.disabled = true;
        } else {
            btn.classList.remove('loading');
            btn.disabled = false;
        }
    });
}

function showMessage(message, type) {
    alert(message);
}
