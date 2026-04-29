try:
    import eventlet
    eventlet.monkey_patch()
except ImportError:
    pass

from flask import Flask, render_template, request, jsonify
from flask_socketio import SocketIO, emit, join_room, leave_room, rooms
from flask_sqlalchemy import SQLAlchemy
import hashlib
import random
import math
import time
import uuid
import json
from datetime import datetime
from collections import defaultdict

try:
    import numpy as np
    HAS_NUMPY = True
except ImportError:
    HAS_NUMPY = False

app = Flask(__name__)
app.config['SECRET_KEY'] = 'math-lab-2026-secret-key'
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///math_lab.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

socketio = SocketIO(
    app, 
    cors_allowed_origins="*",
    async_mode='threading',
    logger=True,
    engineio_logger=False,
    ping_timeout=60,
    ping_interval=25
)

db = SQLAlchemy(app)

class User(db.Model):
    id = db.Column(db.String(64), primary_key=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    total_attempts = db.Column(db.Integer, default=0)
    correct_attempts = db.Column(db.Integer, default=0)
    total_time_spent = db.Column(db.Integer, default=0)
    current_question_index = db.Column(db.Integer, default=0)
    last_active = db.Column(db.DateTime, default=datetime.utcnow)
    socket_id = db.Column(db.String(128), nullable=True)

class QuizHistory(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(64), db.ForeignKey('user.id'), nullable=False)
    question_index = db.Column(db.Integer, default=0)
    question_type = db.Column(db.String(50), nullable=False)
    a = db.Column(db.Integer, nullable=False)
    b = db.Column(db.Integer, nullable=False)
    c = db.Column(db.Integer, nullable=False)
    x1 = db.Column(db.Float, nullable=False)
    x2 = db.Column(db.Float, nullable=False)
    user_answer_x1 = db.Column(db.Float, nullable=True)
    user_answer_x2 = db.Column(db.Float, nullable=True)
    is_correct = db.Column(db.Boolean, default=False)
    partial_correct = db.Column(db.Boolean, default=False)
    time_spent = db.Column(db.Integer, nullable=True)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

class VoiceSession(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(64), nullable=False)
    session_id = db.Column(db.String(64), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    transcript = db.Column(db.Text, nullable=True)
    intent = db.Column(db.String(50), nullable=True)
    confidence = db.Column(db.Float, default=0.0)

class CollaborativeSession(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    session_code = db.Column(db.String(8), unique=True, nullable=False)
    host_user_id = db.Column(db.String(64), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    is_active = db.Column(db.Boolean, default=True)
    question_index = db.Column(db.Integer, default=0)

class CollaborativeParticipant(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    session_id = db.Column(db.Integer, db.ForeignKey('collaborative_session.id'), nullable=False)
    user_id = db.Column(db.String(64), nullable=False)
    joined_at = db.Column(db.DateTime, default=datetime.utcnow)
    score = db.Column(db.Integer, default=0)
    is_ready = db.Column(db.Boolean, default=False)

class ConnectedUser:
    def __init__(self, user_id, socket_id):
        self.user_id = user_id
        self.socket_id = socket_id
        self.joined_at = time.time()
        self.last_ping = time.time()
        self.current_room = None
        self.is_speaking = False
        self.voice_buffer = []

connected_users = {}
user_socket_map = {}
room_users = defaultdict(set)

class AdaptiveCoordinateSystem:
    def __init__(self, a=1, b=0, c=0):
        self.a = a
        self.b = b
        self.c = c
        self.padding_factor = 1.2
        self.min_range = 4.0
        self.max_range = 100.0
    
    def set_coefficients(self, a, b, c):
        self.a = a
        self.b = b
        self.c = c
    
    def calculate_roots(self):
        discriminant = self.b**2 - 4 * self.a * self.c
        
        if discriminant > 0:
            x1 = (-self.b + math.sqrt(discriminant)) / (2 * self.a)
            x2 = (-self.b - math.sqrt(discriminant)) / (2 * self.a)
            return [x1, x2]
        elif discriminant == 0:
            x = -self.b / (2 * self.a)
            return [x]
        else:
            return []
    
    def calculate_vertex(self):
        x = -self.b / (2 * self.a)
        y = self.a * x**2 + self.b * x + self.c
        return x, y
    
    def calculate_critical_points(self):
        points = []
        
        roots = self.calculate_roots()
        for r in roots:
            points.append((r, 0))
        
        vertex_x, vertex_y = self.calculate_vertex()
        points.append((vertex_x, vertex_y))
        
        y_intercept = self.c
        points.append((0, y_intercept))
        
        return points
    
    def calculate_optimal_view(self):
        critical_points = self.calculate_critical_points()
        
        if not critical_points:
            return {
                'x_min': -10, 'x_max': 10,
                'y_min': -10, 'y_max': 10,
                'center_x': 0, 'center_y': 0
            }
        
        x_values = [p[0] for p in critical_points]
        y_values = [p[1] for p in critical_points]
        
        sample_x = list(range(-100, 101))
        for x in sample_x:
            y = self.a * x**2 + self.b * x + self.c
            y_values.append(y)
        
        x_min = min(x_values)
        x_max = max(x_values)
        y_min = min(y_values)
        y_max = max(y_values)
        
        x_range = x_max - x_min
        y_range = y_max - y_min
        
        x_range = max(x_range, self.min_range)
        y_range = max(y_range, self.min_range)
        
        x_center = (x_min + x_max) / 2
        y_center = (y_min + y_max) / 2
        
        x_half = x_range * self.padding_factor / 2
        y_half = y_range * self.padding_factor / 2
        
        max_half = max(x_half, y_half)
        
        optimal_view = {
            'x_min': x_center - max_half,
            'x_max': x_center + max_half,
            'y_min': y_center - max_half,
            'y_max': y_center + max_half,
            'center_x': x_center,
            'center_y': y_center,
            'roots': self.calculate_roots(),
            'vertex': self.calculate_vertex()
        }
        
        return optimal_view
    
    def generate_parabola_points(self, x_min, x_max, num_points=200):
        points = []
        step = (x_max - x_min) / (num_points - 1)
        
        for i in range(num_points):
            x = x_min + i * step
            y = self.a * x**2 + self.b * x + self.c
            points.append({'x': x, 'y': y})
        
        return points

class VoiceNoiseReducer:
    def __init__(self):
        self.noise_floor = 0.01
        self.smoothing_factor = 0.3
        self.noise_samples = []
    
    def collect_noise_sample(self, audio_data):
        if HAS_NUMPY:
            amplitude = np.abs(audio_data).mean()
            self.noise_samples.append(amplitude)
            if len(self.noise_samples) > 50:
                self.noise_samples = self.noise_samples[-50:]
            self.noise_floor = np.mean(self.noise_samples) * 1.5
    
    def reduce_noise(self, audio_data):
        if not HAS_NUMPY:
            return audio_data
        
        audio_np = np.array(audio_data, dtype=np.float32)
        
        mask = np.abs(audio_np) > self.noise_floor
        
        reduced = audio_np * mask
        
        smoothed = self.smooth_audio(reduced)
        
        return smoothed.tolist()
    
    def smooth_audio(self, audio_data, window_size=5):
        if len(audio_data) < window_size:
            return audio_data
        
        smoothed = np.convolve(audio_data, np.ones(window_size)/window_size, mode='same')
        return smoothed
    
    def calculate_snr(self, signal, noise=None):
        if not HAS_NUMPY:
            return 20.0
        
        signal_power = np.mean(np.array(signal)**2)
        noise_power = self.noise_floor**2 if noise is None else np.mean(np.array(noise)**2)
        
        if noise_power == 0:
            return 100.0
        
        snr = 10 * np.log10(signal_power / noise_power)
        return float(snr)
    
    def is_speech_detected(self, audio_chunk, threshold_db=10.0):
        if not HAS_NUMPY:
            return True
        
        audio_np = np.array(audio_chunk)
        signal_power = np.mean(audio_np**2)
        noise_power = self.noise_floor**2
        
        if noise_power == 0:
            return True
        
        snr = 10 * np.log10(signal_power / noise_power + 1e-10)
        return snr > threshold_db

class VoiceCommandParser:
    def __init__(self):
        self.command_patterns = {
            'set_root': [
                r'x[₁1]\s*[=等于是为\s:：]*([-−]?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)',
                r'x[₂2]\s*[=等于是为\s:：]*([-−]?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)',
                r'(第一个根|第一根)\s*[=等于是为\s:：]*([-−]?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)',
                r'(第二个根|第二根)\s*[=等于是为\s:：]*([-−]?\d+(\.\d+)?|[零一二两三四五六七八九十百千万点]+)',
            ],
            'submit': [r'提交|确认答案|交卷|完成'],
            'reveal': [r'显示答案|看答案|答案是什么|正确答案'],
            'next': [r'下一题|下一个|下道题|next'],
            'prev': [r'上一题|上一个|上道题|previous'],
            'stats': [r'统计|成绩|记录|数据|statistics|stats'],
            'zoom_in': [r'放大|zoom in|变大'],
            'zoom_out': [r'缩小|zoom out|变小'],
            'reset': [r'重置|reset|恢复|回到原位'],
            'question': [r'为什么|怎么|什么是|解释|讲解|说明|什么'],
        }
        
        self.chinese_numbers = {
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
        }
    
    def parse_chinese_number(self, text):
        if not text:
            return None
        
        text = text.replace('−', '-')
        
        import re
        arabic_match = re.search(r'-?\d+(\.\d+)?', text)
        if arabic_match:
            try:
                return float(arabic_match.group())
            except:
                pass
        
        is_negative = False
        if '负' in text or text.startswith('-'):
            is_negative = True
            text = text.replace('负', '').replace('-', '')
        
        result = 0
        temp = 0
        
        for char in text:
            if char in self.chinese_numbers:
                num = self.chinese_numbers[char]
                if num >= 10:
                    if temp == 0:
                        temp = 1
                    result += temp * num
                    temp = 0
                else:
                    temp = num
        
        result += temp
        
        if '点' in text:
            parts = text.split('点')
            if len(parts) > 1:
                decimal = 0
                for i, c in enumerate(parts[1]):
                    if c in self.chinese_numbers and self.chinese_numbers[c] < 10:
                        decimal += self.chinese_numbers[c] * (10 ** -(i + 1))
                result += decimal
        
        return -result if is_negative else result
    
    def parse(self, text):
        if not text or not text.strip():
            return {'type': 'empty', 'text': text}
        
        text = text.strip().lower()
        
        for cmd_type, patterns in self.command_patterns.items():
            for pattern in patterns:
                import re
                matches = re.finditer(pattern, text)
                for match in matches:
                    if cmd_type == 'set_root':
                        full_match = match.group(0)
                        value = match.group(1) if match.lastindex >= 1 else None
                        
                        if '1' in full_match or '₁' in full_match or '第一' in full_match:
                            return {
                                'type': 'set_root',
                                'root_index': 0,
                                'value': self.parse_chinese_number(value or full_match),
                                'text': text,
                                'confidence': 0.85
                            }
                        elif '2' in full_match or '₂' in full_match or '第二' in full_match:
                            return {
                                'type': 'set_root',
                                'root_index': 1,
                                'value': self.parse_chinese_number(value or full_match),
                                'text': text,
                                'confidence': 0.85
                            }
                    
                    return {
                        'type': cmd_type,
                        'text': text,
                        'confidence': 0.9
                    }
        
        numbers = []
        import re
        num_patterns = [
            r'-?\d+(\.\d+)?',
            r'[负]?[零一二两三四五六七八九十百千万点]+'
        ]
        
        for pattern in num_patterns:
            matches = re.finditer(pattern, text)
            for match in matches:
                num = self.parse_chinese_number(match.group())
                if num is not None and num not in numbers:
                    numbers.append(num)
        
        if len(numbers) >= 1:
            return {
                'type': 'set_roots',
                'roots': numbers[:2],
                'text': text,
                'confidence': 0.75
            }
        
        return {
            'type': 'unknown',
            'text': text,
            'confidence': 0.3
        }

class AIKnowledgeBase:
    def __init__(self):
        self.knowledge = {
            '开口向上': '当一元二次方程的二次项系数 a > 0 时，抛物线开口向上。你可以想象一个笑脸形状 😊。\n\n数学原理：随着 x 趋向正无穷或负无穷，x² 始终为正，当 a > 0 时，函数值趋向正无穷。',
            '开口向下': '当一元二次方程的二次项系数 a < 0 时，抛物线开口向下。你可以想象一个哭脸形状 😢。\n\n数学原理：随着 x 趋向正无穷或负无穷，x² 始终为正，当 a < 0 时，函数值趋向负无穷。',
            '判别式': '判别式 Δ = b² - 4ac 决定了方程根的情况：\n\n• Δ > 0：两个不同的实根\n• Δ = 0：一个重根（两个相等的实根）\n• Δ < 0：两个共轭复根（没有实根）',
            'Δ=0': '当判别式 Δ = 0 时，方程有且只有一个实根（重根）。\n\n几何意义：抛物线与 x 轴相切于一点，这个点就是顶点。',
            'Δ大于0': '当判别式 Δ > 0 时，方程有两个不同的实根。\n\n几何意义：抛物线与 x 轴交于两个不同的点。',
            'Δ小于0': '当判别式 Δ < 0 时，方程没有实根，只有两个共轭复根。\n\n几何意义：抛物线与 x 轴没有交点，始终在 x 轴上方（a > 0）或下方（a < 0）。',
            '一元二次方程': '一元二次方程的一般形式是：\n\nax² + bx + c = 0  (a ≠ 0)\n\n解法有：\n1. 公式法：x = (-b ± √Δ) / 2a\n2. 因式分解法\n3. 配方法',
            '求根公式': '一元二次方程的求根公式是：\n\nx₁,₂ = (-b ± √(b² - 4ac)) / 2a\n\n其中 Δ = b² - 4ac 称为判别式。',
            '顶点': '抛物线的顶点坐标是：\n\nx = -b/(2a)\ny = f(-b/(2a)) = c - b²/(4a)\n\n• 当 a > 0 时，顶点是最低点（最小值点）\n• 当 a < 0 时，顶点是最高点（最大值点）',
            '对称轴': '抛物线的对称轴是直线：\n\nx = -b/(2a)\n\n这条直线垂直于 x 轴，并经过顶点。',
            '韦达定理': '韦达定理（根与系数的关系）：\n\n• x₁ + x₂ = -b/a （根的和）\n• x₁ × x₂ = c/a （根的积）\n\n利用韦达定理可以在不解方程的情况下计算根的和与积。',
            '因式分解': '因式分解法解一元二次方程步骤：\n1. 将方程化为标准形式\n2. 将二次三项式分解为两个一次式的乘积\n3. 令每个一次式等于0，解出根\n\n例如：x² - 5x + 6 = 0 可分解为 (x-2)(x-3) = 0，根为 x=2 和 x=3。',
            '配方法': '配方法解一元二次方程步骤：\n1. 将常数项移到等号右边\n2. 两边同时除以二次项系数 a\n3. 两边同时加上一次项系数一半的平方\n4. 左边配成完全平方，右边合并\n5. 开平方求解',
            '图像为什么开口向上': '这取决于二次项系数 a 的符号：\n\n• 当 a > 0 时，x² 的系数为正，随着 |x| 增大，函数值趋向正无穷，所以开口向上。\n• 当 a < 0 时，x² 的系数为负，随着 |x| 增大，函数值趋向负无穷，所以开口向下。\n\n你可以把 a 看作是"开口方向控制器"！'
        }
    
    def answer(self, question, current_question=None):
        q = question.lower()
        
        for key, answer in self.knowledge.items():
            if key.lower() in q:
                return answer
        
        if current_question:
            if 'a' in q or '二次项系数' in q:
                return f'当前方程的二次项系数 a = {current_question["a"]}。\n\n{current_question["a"] > 0 and "因为 a > 0，所以抛物线开口向上。" or "因为 a < 0，所以抛物线开口向下。"}'
            
            if 'b' in q or '一次项系数' in q:
                return f'当前方程的一次项系数 b = {current_question["b"]}。'
            
            if 'c' in q or '常数项' in q:
                return f'当前方程的常数项 c = {current_question["c"]}。'
            
            if '判别式' in q or 'delta' in q or 'Δ' in q:
                delta = current_question['discriminant']
                explanation = f'当前方程的判别式 Δ = b² - 4ac = {current_question["b"]}² - 4×{current_question["a"]}×{current_question["c"]} = {delta}。\n\n'
                if delta > 0:
                    explanation += 'Δ > 0，方程有两个不同的实根。'
                elif delta == 0:
                    explanation += 'Δ = 0，方程有一个重根。'
                else:
                    explanation += 'Δ < 0，方程有两个共轭复根。'
                return explanation
            
            if '真实根' in q or '正确答案' in q or '根是多少' in q or '解' in q:
                if current_question['solution_type'] == 'real_equal':
                    return f'当前方程的根是 x = {current_question["x1"]}（重根）。'
                elif current_question['solution_type'] == 'real_distinct':
                    return f'当前方程的两个根是 x₁ = {current_question["x1"]}，x₂ = {current_question["x2"]}。'
                else:
                    return '当前方程没有实根，只有复数根。'
        
        return '这是一个很好的问题！我是一个AI数学助教，可以回答关于一元二次方程的问题。\n\n你可以问我：\n• "判别式是什么？"\n• "为什么图像开口向上？"\n• "韦达定理是什么？"\n• "配方法怎么用？"'

voice_parser = VoiceCommandParser()
ai_knowledge = AIKnowledgeBase()
voice_reducers = {}

def get_deterministic_seed(user_id, question_index=0):
    combined = f"{user_id}_{question_index}"
    hash_value = hashlib.sha256(combined.encode()).hexdigest()
    return int(hash_value[:16], 16)

def generate_quadratic_equation(seed):
    rng = random.Random(seed)
    
    a = rng.randint(1, 5)
    x1 = rng.randint(-10, 10)
    x2 = rng.randint(-10, 10)
    
    b = -a * (x1 + x2)
    c = a * x1 * x2
    
    discriminant = b**2 - 4*a*c
    
    if discriminant > 0:
        solution_type = "real_distinct"
        solution_text = f"两个不同的实根: x₁ = {x1}, x₂ = {x2}"
    elif discriminant == 0:
        solution_type = "real_equal"
        solution_text = f"一个实根(重根): x = {x1}"
    else:
        solution_type = "complex"
        solution_text = f"两个共轭复根"
    
    latex_terms = []
    if a == 1:
        latex_terms.append("x^2")
    elif a == -1:
        latex_terms.append("-x^2")
    else:
        latex_terms.append(f"{a}x^2")
    
    if b != 0:
        if b == 1:
            latex_terms.append("+ x")
        elif b == -1:
            latex_terms.append("- x")
        elif b > 0:
            latex_terms.append(f"+ {b}x")
        else:
            latex_terms.append(f"- {abs(b)}x")
    
    if c != 0:
        if c > 0:
            latex_terms.append(f"+ {c}")
        else:
            latex_terms.append(f"- {abs(c)}")
    
    latex_equation = " ".join(latex_terms) + " = 0"
    
    real_roots = []
    if solution_type == "real_equal":
        real_roots = [float(x1)]
    elif solution_type == "real_distinct":
        real_roots = [float(x1), float(x2)]
    
    adaptive_system = AdaptiveCoordinateSystem(a, b, c)
    optimal_view = adaptive_system.calculate_optimal_view()
    
    graph_points = adaptive_system.generate_parabola_points(
        optimal_view['x_min'], 
        optimal_view['x_max']
    )
    
    return {
        "type": "quadratic_equation",
        "equation_latex": latex_equation,
        "a": a,
        "b": b,
        "c": c,
        "discriminant": discriminant,
        "solution_type": solution_type,
        "solution_text": solution_text,
        "x1": x1,
        "x2": x2,
        "real_roots": real_roots,
        "optimal_view": optimal_view,
        "graph_points": graph_points
    }

def check_answer(correct_data, user_answer_x1, user_answer_x2):
    tolerance = 0.1
    
    x1 = correct_data["x1"]
    x2 = correct_data["x2"]
    solution_type = correct_data["solution_type"]
    
    if solution_type == "complex":
        return {
            "is_correct": False,
            "partial_correct": False,
            "message": "这是一个复数根问题，系统暂不支持用户输入复数答案",
            "error_x1": None,
            "error_x2": None
        }
    
    user_answers = []
    if user_answer_x1 is not None:
        user_answers.append(float(user_answer_x1))
    if user_answer_x2 is not None and user_answer_x2 != user_answer_x1:
        user_answers.append(float(user_answer_x2))
    
    if not user_answers:
        return {
            "is_correct": False,
            "partial_correct": False,
            "message": "请输入至少一个答案",
            "error_x1": None,
            "error_x2": None
        }
    
    if solution_type == "real_equal":
        for ua in user_answers:
            if abs(ua - x1) <= tolerance:
                return {
                    "is_correct": True,
                    "partial_correct": True,
                    "message": "答案正确！",
                    "error_x1": ua - x1,
                    "error_x2": None
                }
        return {
            "is_correct": False,
            "partial_correct": False,
            "message": f"答案错误。正确答案是: x = {x1}",
            "error_x1": user_answers[0] - x1 if user_answers else None,
            "error_x2": None
        }
    
    correct_roots = {x1, x2}
    matched_correct = set()
    errors = []
    
    for ua in user_answers:
        for cr in correct_roots:
            if cr not in matched_correct and abs(ua - cr) <= tolerance:
                matched_correct.add(cr)
                errors.append(ua - cr)
                break
    
    if len(matched_correct) == 2:
        return {
            "is_correct": True,
            "partial_correct": True,
            "message": "答案完全正确！",
            "error_x1": errors[0] if len(errors) > 0 else None,
            "error_x2": errors[1] if len(errors) > 1 else None
        }
    elif len(matched_correct) == 1:
        return {
            "is_correct": False,
            "partial_correct": True,
            "message": f"部分正确！你找到了一个根。正确答案是: x₁ = {x1}, x₂ = {x2}",
            "error_x1": errors[0] if len(errors) > 0 else None,
            "error_x2": None
        }
    else:
        return {
            "is_correct": False,
            "partial_correct": False,
            "message": f"答案错误。正确答案是: x₁ = {x1}, x₂ = {x2}",
            "error_x1": user_answers[0] - x1 if user_answers else None,
            "error_x2": user_answers[1] - x2 if len(user_answers) > 1 else None
        }

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/generate_visitor_id', methods=['GET'])
def generate_visitor_id():
    visitor_id = str(uuid.uuid4())[:12]
    return jsonify({
        "success": True,
        "visitor_id": visitor_id,
        "protocol": "websocket",
        "endpoint": "/socket.io"
    })

@app.route('/api/get_question', methods=['POST'])
def get_question_http():
    data = request.get_json()
    user_id = data.get('user_id', '').strip()
    question_index = data.get('question_index', 0)
    
    if not user_id:
        return jsonify({"success": False, "message": "用户ID不能为空"})
    
    user = User.query.get(user_id)
    if not user:
        user = User(id=user_id, current_question_index=question_index)
        db.session.add(user)
        db.session.commit()
    else:
        user.current_question_index = question_index
        db.session.commit()
    
    question = generate_quadratic_equation(get_deterministic_seed(user_id, question_index))
    
    return jsonify({
        "success": True,
        "question": question,
        "question_index": question_index,
        "start_time": time.time()
    })

@app.route('/api/submit_answer', methods=['POST'])
def submit_answer_http():
    data = request.get_json()
    user_id = data.get('user_id', '').strip()
    question_index = data.get('question_index', 0)
    answer_x1 = data.get('answer_x1')
    answer_x2 = data.get('answer_x2')
    start_time = data.get('start_time')
    
    if not user_id:
        return jsonify({"success": False, "message": "用户ID不能为空"})
    
    question = generate_quadratic_equation(get_deterministic_seed(user_id, question_index))
    
    user_answer_x1 = None
    user_answer_x2 = None
    
    if answer_x1 is not None and answer_x1 != '':
        try:
            user_answer_x1 = float(answer_x1)
        except ValueError:
            pass
    
    if answer_x2 is not None and answer_x2 != '':
        try:
            user_answer_x2 = float(answer_x2)
        except ValueError:
            pass
    
    result = check_answer(question, user_answer_x1, user_answer_x2)
    
    time_spent = None
    if start_time:
        try:
            time_spent = int(time.time() - float(start_time))
        except:
            pass
    
    user = User.query.get(user_id)
    if not user:
        user = User(id=user_id)
        db.session.add(user)
    
    user.total_attempts += 1
    if result["is_correct"]:
        user.correct_attempts += 1
    if time_spent:
        user.total_time_spent += time_spent
    
    history = QuizHistory(
        user_id=user_id,
        question_index=question_index,
        question_type=question["type"],
        a=question["a"],
        b=question["b"],
        c=question["c"],
        x1=question["x1"],
        x2=question["x2"],
        user_answer_x1=user_answer_x1,
        user_answer_x2=user_answer_x2,
        is_correct=result["is_correct"],
        partial_correct=result["partial_correct"],
        time_spent=time_spent
    )
    db.session.add(history)
    db.session.commit()
    
    return jsonify({
        "success": True,
        "is_correct": result["is_correct"],
        "partial_correct": result["partial_correct"],
        "message": result["message"],
        "correct_answer": question["solution_text"],
        "x1_correct": question["x1"],
        "x2_correct": question["x2"],
        "real_roots": question["real_roots"],
        "error_x1": result["error_x1"],
        "error_x2": result["error_x2"],
        "time_spent": time_spent
    })

@app.route('/api/user_stats', methods=['GET'])
def user_stats_http():
    user_id = request.args.get('user_id', '').strip()
    
    if not user_id:
        return jsonify({"success": False, "message": "请提供用户ID"})
    
    user = User.query.get(user_id)
    if not user:
        return jsonify({
            "success": True,
            "user_id": user_id,
            "total_attempts": 0,
            "correct_attempts": 0,
            "accuracy": 0,
            "avg_time_spent": 0,
            "current_question_index": 0,
            "history": []
        })
    
    history = QuizHistory.query.filter_by(user_id=user_id).order_by(
        QuizHistory.timestamp.desc()
    ).limit(10).all()
    
    history_list = []
    for h in history:
        history_list.append({
            "question_index": h.question_index,
            "a": h.a,
            "b": h.b,
            "c": h.c,
            "x1_correct": h.x1,
            "x2_correct": h.x2,
            "user_answer_x1": h.user_answer_x1,
            "user_answer_x2": h.user_answer_x2,
            "is_correct": h.is_correct,
            "partial_correct": h.partial_correct,
            "time_spent": h.time_spent,
            "timestamp": h.timestamp.strftime("%Y-%m-%d %H:%M:%S")
        })
    
    accuracy = 0
    if user.total_attempts > 0:
        accuracy = round((user.correct_attempts / user.total_attempts) * 100, 2)
    
    avg_time = 0
    if user.total_attempts > 0:
        avg_time = round(user.total_time_spent / user.total_attempts, 2)
    
    return jsonify({
        "success": True,
        "user_id": user_id,
        "total_attempts": user.total_attempts,
        "correct_attempts": user.correct_attempts,
        "accuracy": accuracy,
        "avg_time_spent": avg_time,
        "current_question_index": user.current_question_index or 0,
        "history": history_list
    })

@socketio.on('connect')
def handle_connect():
    socket_id = request.sid
    print(f"[WebSocket] Client connected: {socket_id}")
    
    emit('connected', {
        'socket_id': socket_id,
        'message': 'Connected to Math Lab Server',
        'protocol': 'websocket',
        'heartbeat_interval': 25000
    })

@socketio.on('disconnect')
def handle_disconnect():
    socket_id = request.sid
    print(f"[WebSocket] Client disconnected: {socket_id}")
    
    if socket_id in connected_users:
        user = connected_users.pop(socket_id)
        if user.user_id in user_socket_map:
            del user_socket_map[user.user_id]
        
        for room in rooms():
            if room in room_users:
                room_users[room].discard(socket_id)

@socketio.on('authenticate')
def handle_authenticate(data):
    socket_id = request.sid
    user_id = data.get('user_id')
    
    if not user_id:
        emit('auth_error', {'message': '用户ID不能为空'})
        return
    
    connected_user = ConnectedUser(user_id, socket_id)
    connected_users[socket_id] = connected_user
    user_socket_map[user_id] = socket_id
    
    user = User.query.get(user_id)
    if not user:
        user = User(id=user_id, socket_id=socket_id)
        db.session.add(user)
    else:
        user.socket_id = socket_id
        user.last_active = datetime.utcnow()
    db.session.commit()
    
    print(f"[WebSocket] User authenticated: {user_id} (socket: {socket_id})")
    
    emit('authenticated', {
        'success': True,
        'user_id': user_id,
        'message': '认证成功',
        'current_question_index': user.current_question_index or 0
    })

@socketio.on('get_question')
def handle_get_question(data):
    socket_id = request.sid
    user_id = data.get('user_id')
    question_index = data.get('question_index', 0)
    
    if not user_id:
        emit('question_error', {'message': '用户ID不能为空'})
        return
    
    user = User.query.get(user_id)
    if not user:
        user = User(id=user_id, current_question_index=question_index)
        db.session.add(user)
        db.session.commit()
    else:
        user.current_question_index = question_index
        user.last_active = datetime.utcnow()
        db.session.commit()
    
    question = generate_quadratic_equation(get_deterministic_seed(user_id, question_index))
    
    emit('question', {
        'success': True,
        'question': question,
        'question_index': question_index,
        'start_time': time.time()
    })

@socketio.on('submit_answer')
def handle_submit_answer(data):
    socket_id = request.sid
    user_id = data.get('user_id')
    question_index = data.get('question_index', 0)
    answer_x1 = data.get('answer_x1')
    answer_x2 = data.get('answer_x2')
    start_time = data.get('start_time')
    
    if not user_id:
        emit('submit_error', {'message': '用户ID不能为空'})
        return
    
    question = generate_quadratic_equation(get_deterministic_seed(user_id, question_index))
    
    user_answer_x1 = None
    user_answer_x2 = None
    
    if answer_x1 is not None and answer_x1 != '':
        try:
            user_answer_x1 = float(answer_x1)
        except ValueError:
            pass
    
    if answer_x2 is not None and answer_x2 != '':
        try:
            user_answer_x2 = float(answer_x2)
        except ValueError:
            pass
    
    result = check_answer(question, user_answer_x1, user_answer_x2)
    
    time_spent = None
    if start_time:
        try:
            time_spent = int(time.time() - float(start_time))
        except:
            pass
    
    user = User.query.get(user_id)
    if not user:
        user = User(id=user_id)
        db.session.add(user)
    
    user.total_attempts += 1
    if result["is_correct"]:
        user.correct_attempts += 1
    if time_spent:
        user.total_time_spent += time_spent
    user.last_active = datetime.utcnow()
    
    history = QuizHistory(
        user_id=user_id,
        question_index=question_index,
        question_type=question["type"],
        a=question["a"],
        b=question["b"],
        c=question["c"],
        x1=question["x1"],
        x2=question["x2"],
        user_answer_x1=user_answer_x1,
        user_answer_x2=user_answer_x2,
        is_correct=result["is_correct"],
        partial_correct=result["partial_correct"],
        time_spent=time_spent
    )
    db.session.add(history)
    db.session.commit()
    
    emit('answer_result', {
        'success': True,
        'is_correct': result["is_correct"],
        'partial_correct': result["partial_correct"],
        'message': result["message"],
        'correct_answer': question["solution_text"],
        'x1_correct': question["x1"],
        'x2_correct': question["x2"],
        'real_roots': question["real_roots"],
        'error_x1': result["error_x1"],
        'error_x2': result["error_x2"],
        'time_spent': time_spent
    })

@socketio.on('voice_transcript')
def handle_voice_transcript(data):
    socket_id = request.sid
    user_id = data.get('user_id')
    transcript = data.get('transcript', '')
    confidence = data.get('confidence', 0.0)
    
    print(f"[Voice] Transcript from {user_id}: {transcript} (confidence: {confidence})")
    
    if user_id not in voice_reducers:
        voice_reducers[user_id] = VoiceNoiseReducer()
    
    parsed = voice_parser.parse(transcript)
    
    voice_session = VoiceSession(
        user_id=user_id,
        session_id=str(uuid.uuid4())[:8],
        transcript=transcript,
        intent=parsed['type'],
        confidence=parsed.get('confidence', 0.5)
    )
    db.session.add(voice_session)
    db.session.commit()
    
    emit('voice_parsed', {
        'success': True,
        'transcript': transcript,
        'parsed': parsed,
        'session_id': voice_session.session_id
    })

@socketio.on('ai_question')
def handle_ai_question(data):
    socket_id = request.sid
    user_id = data.get('user_id')
    question = data.get('question', '')
    current_question_data = data.get('current_question')
    
    print(f"[AI] Question from {user_id}: {question}")
    
    answer = ai_knowledge.answer(question, current_question_data)
    
    emit('ai_response', {
        'success': True,
        'question': question,
        'answer': answer
    })

@socketio.on('get_user_stats')
def handle_get_user_stats(data):
    socket_id = request.sid
    user_id = data.get('user_id', '').strip()
    
    if not user_id:
        emit('stats_error', {'message': '请提供用户ID'})
        return
    
    user = User.query.get(user_id)
    if not user:
        emit('stats', {
            "success": True,
            "user_id": user_id,
            "total_attempts": 0,
            "correct_attempts": 0,
            "accuracy": 0,
            "avg_time_spent": 0,
            "current_question_index": 0,
            "history": []
        })
        return
    
    history = QuizHistory.query.filter_by(user_id=user_id).order_by(
        QuizHistory.timestamp.desc()
    ).limit(10).all()
    
    history_list = []
    for h in history:
        history_list.append({
            "question_index": h.question_index,
            "a": h.a,
            "b": h.b,
            "c": h.c,
            "x1_correct": h.x1,
            "x2_correct": h.x2,
            "user_answer_x1": h.user_answer_x1,
            "user_answer_x2": h.user_answer_x2,
            "is_correct": h.is_correct,
            "partial_correct": h.partial_correct,
            "time_spent": h.time_spent,
            "timestamp": h.timestamp.strftime("%Y-%m-%d %H:%M:%S")
        })
    
    accuracy = 0
    if user.total_attempts > 0:
        accuracy = round((user.correct_attempts / user.total_attempts) * 100, 2)
    
    avg_time = 0
    if user.total_attempts > 0:
        avg_time = round(user.total_time_spent / user.total_attempts, 2)
    
    emit('stats', {
        "success": True,
        "user_id": user_id,
        "total_attempts": user.total_attempts,
        "correct_attempts": user.correct_attempts,
        "accuracy": accuracy,
        "avg_time_spent": avg_time,
        "current_question_index": user.current_question_index or 0,
        "history": history_list
    })

@socketio.on('calculate_optimal_view')
def handle_calculate_optimal_view(data):
    a = data.get('a', 1)
    b = data.get('b', 0)
    c = data.get('c', 0)
    
    adaptive_system = AdaptiveCoordinateSystem(a, b, c)
    optimal_view = adaptive_system.calculate_optimal_view()
    graph_points = adaptive_system.generate_parabola_points(
        optimal_view['x_min'], 
        optimal_view['x_max']
    )
    
    emit('optimal_view', {
        'success': True,
        'optimal_view': optimal_view,
        'graph_points': graph_points
    })

@socketio.on('drag_update')
def handle_drag_update(data):
    socket_id = request.sid
    user_id = data.get('user_id')
    a = data.get('a')
    b = data.get('b')
    c = data.get('c')
    
    if None in [a, b, c]:
        return
    
    adaptive_system = AdaptiveCoordinateSystem(a, b, c)
    optimal_view = adaptive_system.calculate_optimal_view()
    graph_points = adaptive_system.generate_parabola_points(
        optimal_view['x_min'], 
        optimal_view['x_max']
    )
    
    emit('drag_updated', {
        'success': True,
        'a': a,
        'b': b,
        'c': c,
        'optimal_view': optimal_view,
        'graph_points': graph_points
    }, broadcast=False)

@socketio.on('ping')
def handle_ping():
    socket_id = request.sid
    if socket_id in connected_users:
        connected_users[socket_id].last_ping = time.time()
    
    emit('pong', {
        'timestamp': time.time(),
        'message': 'pong'
    })

def create_app():
    with app.app_context():
        db.create_all()
    
    return app

with app.app_context():
    db.create_all()

if __name__ == '__main__':
    print("=" * 50)
    print("  Math Lab Server with WebSocket")
    print("=" * 50)
    print(f"  HTTP/WS: http://localhost:5001")
    print(f"  SocketIO Endpoint: /socket.io")
    print(f"  Async Mode: threading")
    print("=" * 50)
    
    socketio.run(
        app, 
        host='localhost', 
        port=5001,
        debug=False
    )
