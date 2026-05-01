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

class BCIData(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(64), db.ForeignKey('user.id'), nullable=False)
    question_index = db.Column(db.Integer, default=0)
    
    attention_score = db.Column(db.Float, default=0.5)
    meditation_score = db.Column(db.Float, default=0.5)
    
    alpha_power = db.Column(db.Float, default=0.0)
    beta_power = db.Column(db.Float, default=0.0)
    theta_power = db.Column(db.Float, default=0.0)
    delta_power = db.Column(db.Float, default=0.0)
    gamma_power = db.Column(db.Float, default=0.0)
    
    cognitive_load = db.Column(db.Float, default=0.5)
    confusion_score = db.Column(db.Float, default=0.0)
    engagement_score = db.Column(db.Float, default=0.5)
    
    interaction_duration = db.Column(db.Float, default=0.0)
    interaction_type = db.Column(db.String(50), nullable=True)
    interaction_target = db.Column(db.String(50), nullable=True)
    
    a_coefficient = db.Column(db.Float, nullable=True)
    b_coefficient = db.Column(db.Float, nullable=True)
    c_coefficient = db.Column(db.Float, nullable=True)
    
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

class CognitiveState(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(64), db.ForeignKey('user.id'), nullable=False)
    
    state_type = db.Column(db.String(50), nullable=False)
    confidence = db.Column(db.Float, default=0.0)
    
    start_time = db.Column(db.DateTime, default=datetime.utcnow)
    end_time = db.Column(db.DateTime, nullable=True)
    
    duration = db.Column(db.Float, default=0.0)
    
    context_question_index = db.Column(db.Integer, default=0)
    context_a = db.Column(db.Float, nullable=True)
    context_b = db.Column(db.Float, nullable=True)
    context_c = db.Column(db.Float, nullable=True)
    context_discriminant = db.Column(db.Float, nullable=True)
    
    recommendation_triggered = db.Column(db.Boolean, default=False)
    recommendation_type = db.Column(db.String(50), nullable=True)
    recommendation_effective = db.Column(db.Boolean, nullable=True)
    
    notes = db.Column(db.Text, nullable=True)

class HeatMapData(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(64), db.ForeignKey('user.id'), nullable=False)
    question_index = db.Column(db.Integer, default=0)
    
    x_coordinate = db.Column(db.Float, nullable=False)
    y_coordinate = db.Column(db.Float, nullable=False)
    
    attention_density = db.Column(db.Float, default=0.0)
    confusion_density = db.Column(db.Float, default=0.0)
    dwell_time = db.Column(db.Float, default=0.0)
    
    interaction_count = db.Column(db.Integer, default=0)
    interaction_type = db.Column(db.String(50), nullable=True)
    
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

class RecommendationLog(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(64), db.ForeignKey('user.id'), nullable=False)
    question_index = db.Column(db.Integer, default=0)
    
    trigger_condition = db.Column(db.String(100), nullable=False)
    recommendation_type = db.Column(db.String(50), nullable=False)
    recommendation_content = db.Column(db.Text, nullable=True)
    
    cognitive_state_before = db.Column(db.String(50), nullable=True)
    cognitive_state_after = db.Column(db.String(50), nullable=True)
    
    attention_before = db.Column(db.Float, nullable=True)
    attention_after = db.Column(db.Float, nullable=True)
    
    confusion_before = db.Column(db.Float, nullable=True)
    confusion_after = db.Column(db.Float, nullable=True)
    
    user_feedback = db.Column(db.String(50), nullable=True)
    is_effective = db.Column(db.Boolean, default=False)
    
    shown_at = db.Column(db.DateTime, default=datetime.utcnow)
    dismissed_at = db.Column(db.DateTime, nullable=True)


class LRUCache:
    def __init__(self, max_size=1000):
        self.max_size = max_size
        self.cache = {}
        self.access_order = []
        self.lock = None
        self._init_lock()
    
    def _init_lock(self):
        try:
            import threading
            self.lock = threading.Lock()
        except ImportError:
            self.lock = None
    
    def _acquire(self):
        if self.lock:
            self.lock.acquire()
    
    def _release(self):
        if self.lock:
            self.lock.release()
    
    def get(self, key):
        self._acquire()
        try:
            if key in self.cache:
                self.access_order.remove(key)
                self.access_order.append(key)
                return self.cache[key]
            return None
        finally:
            self._release()
    
    def put(self, key, value):
        self._acquire()
        try:
            if key in self.cache:
                self.access_order.remove(key)
                self.cache[key] = value
            else:
                if len(self.cache) >= self.max_size:
                    oldest_key = self.access_order.pop(0)
                    del self.cache[oldest_key]
                self.cache[key] = value
            self.access_order.append(key)
        finally:
            self._release()
    
    def contains(self, key):
        self._acquire()
        try:
            return key in self.cache
        finally:
            self._release()
    
    def clear(self):
        self._acquire()
        try:
            self.cache.clear()
            self.access_order.clear()
        finally:
            self._release()
    
    def size(self):
        self._acquire()
        try:
            return len(self.cache)
        finally:
            self._release()
    
    def get_stats(self):
        self._acquire()
        try:
            return {
                'size': len(self.cache),
                'max_size': self.max_size,
                'keys': list(self.cache.keys())[:10]
            }
        finally:
            self._release()


class CoordinateService:
    _instance = None
    _initialized = False
    
    def __new__(cls, *args, **kwargs):
        if not cls._instance:
            cls._instance = super().__new__(cls)
        return cls._instance
    
    def __init__(self, cache_size=2000):
        if self._initialized:
            return
        
        self.view_cache = LRUCache(max_size=cache_size)
        self._initialized = False
        self.lock = None
        self._init_lock()
    
    def _init_lock(self):
        try:
            import threading
            self.lock = threading.Lock()
        except ImportError:
            self.lock = None
    
    def _acquire(self):
        if self.lock:
            self.lock.acquire()
    
    def _release(self):
        if self.lock:
            self.lock.release()
    
    def _generate_cache_key(self, a, b, c):
        return f"coord_{a:.6f}_{b:.6f}_{c:.6f}"
    
    def calculate_optimal_view(self, a, b, c, use_cache=True):
        cache_key = self._generate_cache_key(a, b, c)
        
        if use_cache:
            cached = self.view_cache.get(cache_key)
            if cached:
                return cached
        
        self._acquire()
        try:
            adaptive_system = AdaptiveCoordinateSystem(a, b, c)
            optimal_view = adaptive_system.calculate_optimal_view()
            graph_points = adaptive_system.generate_parabola_points(
                optimal_view['x_min'],
                optimal_view['x_max']
            )
            
            result = {
                'optimal_view': optimal_view,
                'graph_points': graph_points,
                'cached': False,
                'timestamp': time.time()
            }
            
            self.view_cache.put(cache_key, {
                'optimal_view': optimal_view,
                'graph_points': graph_points,
                'cached': True,
                'timestamp': time.time()
            })
            
            return result
        finally:
            self._release()
    
    def get_cached_view(self, a, b, c):
        cache_key = self._generate_cache_key(a, b, c)
        return self.view_cache.get(cache_key)
    
    def clear_cache(self):
        self.view_cache.clear()
    
    def get_cache_stats(self):
        return self.view_cache.get_stats()
    
    @classmethod
    def get_instance(cls):
        if not cls._instance:
            cls._instance = cls()
        return cls._instance


class UserSessionContext:
    def __init__(self, user_id, socket_id):
        self.user_id = user_id
        self.socket_id = socket_id
        self.created_at = time.time()
        self.last_active = time.time()
        
        self.bci_analyzer = BCIAnalyzer()
        self.current_question_index = 0
        self.current_question = None
        self.current_coefficients = {'a': 1, 'b': 0, 'c': 0}
        
        self.interaction_history = []
        self.question_history = []
        
        self.custom_data = {}
    
    def update_activity(self):
        self.last_active = time.time()
    
    def set_current_question(self, question):
        self.current_question = question
        if question:
            self.current_coefficients = {
                'a': question.get('a', 1),
                'b': question.get('b', 0),
                'c': question.get('c', 0)
            }
            self.current_question_index = question.get('index', 0)
    
    def record_interaction(self, interaction_type, data=None):
        self.interaction_history.append({
            'type': interaction_type,
            'data': data,
            'timestamp': time.time()
        })
        
        if len(self.interaction_history) > 1000:
            self.interaction_history = self.interaction_history[-500:]
    
    def get_question_context(self):
        return {
            'question_index': self.current_question_index,
            'coefficients': self.current_coefficients,
            'question': self.current_question
        }
    
    def get_duration(self):
        return time.time() - self.created_at
    
    def get_idle_time(self):
        return time.time() - self.last_active


class SessionManager:
    _instance = None
    _initialized = False
    
    def __new__(cls, *args, **kwargs):
        if not cls._instance:
            cls._instance = super().__new__(cls)
        return cls._instance
    
    def __init__(self, max_sessions=10000, session_timeout=3600):
        if self._initialized:
            return
        
        self.max_sessions = max_sessions
        self.session_timeout = session_timeout
        
        self.sessions_by_sid = {}
        self.sessions_by_user_id = {}
        self.room_users = defaultdict(set)
        
        self.lock = None
        self._init_lock()
        self._initialized = True
    
    def _init_lock(self):
        try:
            import threading
            self.lock = threading.Lock()
        except ImportError:
            self.lock = None
    
    def _acquire(self):
        if self.lock:
            self.lock.acquire()
    
    def _release(self):
        if self.lock:
            self.lock.release()
    
    def create_session(self, user_id, socket_id):
        self._acquire()
        try:
            session = UserSessionContext(user_id, socket_id)
            self.sessions_by_sid[socket_id] = session
            self.sessions_by_user_id[user_id] = session
            
            return session
        finally:
            self._release()
    
    def get_session_by_sid(self, socket_id):
        self._acquire()
        try:
            session = self.sessions_by_sid.get(socket_id)
            if session:
                session.update_activity()
            return session
        finally:
            self._release()
    
    def get_session_by_user_id(self, user_id):
        self._acquire()
        try:
            session = self.sessions_by_user_id.get(user_id)
            if session:
                session.update_activity()
            return session
        finally:
            self._release()
    
    def remove_session(self, socket_id):
        self._acquire()
        try:
            session = self.sessions_by_sid.pop(socket_id, None)
            if session:
                if session.user_id in self.sessions_by_user_id:
                    del self.sessions_by_user_id[session.user_id]
                return session
            return None
        finally:
            self._release()
    
    def update_session_socket(self, user_id, new_socket_id):
        self._acquire()
        try:
            session = self.sessions_by_user_id.get(user_id)
            if session:
                if session.socket_id in self.sessions_by_sid:
                    del self.sessions_by_sid[session.socket_id]
                
                session.socket_id = new_socket_id
                self.sessions_by_sid[new_socket_id] = session
                
                return session
            return None
        finally:
            self._release()
    
    def join_room(self, socket_id, room):
        self._acquire()
        try:
            self.room_users[room].add(socket_id)
        finally:
            self._release()
    
    def leave_room(self, socket_id, room):
        self._acquire()
        try:
            if room in self.room_users:
                self.room_users[room].discard(socket_id)
        finally:
            self._release()
    
    def get_room_users(self, room):
        self._acquire()
        try:
            return list(self.room_users.get(room, set()))
        finally:
            self._release()
    
    def get_stats(self):
        self._acquire()
        try:
            return {
                'total_sessions': len(self.sessions_by_sid),
                'total_users': len(self.sessions_by_user_id),
                'total_rooms': len(self.room_users)
            }
        finally:
            self._release()
    
    def cleanup_timeout_sessions(self):
        self._acquire()
        try:
            current_time = time.time()
            timeout_sockets = []
            
            for socket_id, session in self.sessions_by_sid.items():
                if current_time - session.last_active > self.session_timeout:
                    timeout_sockets.append(socket_id)
            
            for socket_id in timeout_sockets:
                self.remove_session(socket_id)
            
            return len(timeout_sockets)
        finally:
            self._release()
    
    @classmethod
    def get_instance(cls):
        if not cls._instance:
            cls._instance = cls()
        return cls._instance


session_manager = SessionManager.get_instance()
coordinate_service = CoordinateService.get_instance()

connected_users = {}
user_socket_map = {}
room_users = defaultdict(set)

class AdaptiveCoordinateSystem:
    LARGE_COEFFICIENT_THRESHOLD_A = 5.0
    LARGE_COEFFICIENT_THRESHOLD_B = 20.0
    LARGE_COEFFICIENT_THRESHOLD_C = 30.0
    Y_RANGE_THRESHOLD = 50.0
    LOG_SCALE_THRESHOLD = 100.0
    
    VISUAL_WEIGHT_VERTEX = 1.0
    VISUAL_WEIGHT_ROOT = 0.9
    VISUAL_WEIGHT_Y_INTERCEPT = 0.6
    VISUAL_WEIGHT_GENERAL = 0.2
    
    def __init__(self, a=1, b=0, c=0):
        self.a = a
        self.b = b
        self.c = c
        self.padding_factor = 1.3
        self.min_range = 4.0
        self.max_range = 200.0
        
        self.mode = 'standard'
        self.log_scale_factor = 1.0
        self.focus_region_radius = 5.0
        self.visual_weights = {}
        self.critical_regions = []
    
    def set_coefficients(self, a, b, c):
        self.a = a
        self.b = b
        self.c = c
        self._analyze_difficulty()
    
    def _analyze_difficulty(self):
        a_abs = abs(self.a)
        b_abs = abs(self.b)
        c_abs = abs(self.c)
        
        discriminant = self.b**2 - 4 * self.a * self.c
        
        is_large_coefficient = (
            a_abs > self.LARGE_COEFFICIENT_THRESHOLD_A or
            b_abs > self.LARGE_COEFFICIENT_THRESHOLD_B or
            c_abs > self.LARGE_COEFFICIENT_THRESHOLD_C
        )
        
        vertex_x, vertex_y = self.calculate_vertex()
        
        sample_ys = [
            self.a * (-3)**2 + self.b * (-3) + self.c,
            self.a * 3**2 + self.b * 3 + self.c,
            vertex_y
        ]
        y_range_estimate = max(sample_ys) - min(sample_ys)
        
        if is_large_coefficient or y_range_estimate > self.Y_RANGE_THRESHOLD:
            if a_abs > 10 or y_range_estimate > self.LOG_SCALE_THRESHOLD:
                self.mode = 'log_scale'
                self.log_scale_factor = max(1.0, a_abs / 5.0)
            else:
                self.mode = 'focus'
                self.focus_region_radius = max(3.0, min(8.0, 50.0 / max(a_abs, 0.5)))
        else:
            self.mode = 'standard'
        
        return {
            'is_large_coefficient': is_large_coefficient,
            'y_range_estimate': y_range_estimate,
            'mode': self.mode,
            'discriminant': discriminant
        }
    
    def calculate_visual_weights(self):
        weights = {}
        
        vertex_x, vertex_y = self.calculate_vertex()
        weights['vertex'] = {
            'x': vertex_x,
            'y': vertex_y,
            'weight': self.VISUAL_WEIGHT_VERTEX,
            'radius': 2.0
        }
        
        roots = self.calculate_roots()
        for i, r in enumerate(roots):
            weights[f'root_{i}'] = {
                'x': r,
                'y': 0,
                'weight': self.VISUAL_WEIGHT_ROOT,
                'radius': 1.5
            }
        
        weights['y_intercept'] = {
            'x': 0,
            'y': self.c,
            'weight': self.VISUAL_WEIGHT_Y_INTERCEPT,
            'radius': 1.0
        }
        
        self.visual_weights = weights
        self.critical_regions = list(weights.values())
        
        return weights
    
    def get_visual_weight_at(self, x):
        max_weight = self.VISUAL_WEIGHT_GENERAL
        
        for region in self.critical_regions:
            distance = abs(x - region['x'])
            if distance < region['radius']:
                weight = region['weight'] * (1 - distance / region['radius'])
                max_weight = max(max_weight, weight)
        
        return max_weight
    
    def calculate_roots(self):
        discriminant = self.b**2 - 4 * self.a * self.c
        
        if discriminant > 1e-10:
            x1 = (-self.b + math.sqrt(discriminant)) / (2 * self.a)
            x2 = (-self.b - math.sqrt(discriminant)) / (2 * self.a)
            return [x1, x2]
        elif abs(discriminant) < 1e-10:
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
            points.append((r, 0, 'root'))
        
        vertex_x, vertex_y = self.calculate_vertex()
        points.append((vertex_x, vertex_y, 'vertex'))
        
        y_intercept = self.c
        points.append((0, y_intercept, 'y_intercept'))
        
        return points
    
    def _transform_y(self, y, center_y=0):
        if self.mode == 'log_scale':
            if y >= center_y:
                offset = y - center_y
                if offset > 0:
                    return center_y + math.log(1 + offset / self.log_scale_factor) * self.log_scale_factor
                else:
                    return y
            else:
                offset = center_y - y
                if offset > 0:
                    return center_y - math.log(1 + offset / self.log_scale_factor) * self.log_scale_factor
                else:
                    return y
        return y
    
    def _inverse_transform_y(self, transformed_y, center_y=0):
        if self.mode == 'log_scale':
            if transformed_y >= center_y:
                offset = transformed_y - center_y
                if offset > 0:
                    return center_y + (math.exp(offset / self.log_scale_factor) - 1) * self.log_scale_factor
                else:
                    return transformed_y
            else:
                offset = center_y - transformed_y
                if offset > 0:
                    return center_y - (math.exp(offset / self.log_scale_factor) - 1) * self.log_scale_factor
                else:
                    return transformed_y
        return transformed_y
    
    def calculate_optimal_view(self):
        difficulty_info = self._analyze_difficulty()
        self.calculate_visual_weights()
        
        critical_points = self.calculate_critical_points()
        
        if not critical_points:
            return {
                'x_min': -10, 'x_max': 10,
                'y_min': -10, 'y_max': 10,
                'center_x': 0, 'center_y': 0,
                'mode': 'standard',
                'visual_weights': {}
            }
        
        x_values = [p[0] for p in critical_points]
        y_values = [p[1] for p in critical_points]
        point_types = [p[2] for p in critical_points]
        
        if self.mode == 'focus':
            vertex_x, vertex_y = self.calculate_vertex()
            
            x_min = vertex_x - self.focus_region_radius
            x_max = vertex_x + self.focus_region_radius
            
            sample_x = [
                x_min,
                vertex_x - self.focus_region_radius * 0.5,
                vertex_x,
                vertex_x + self.focus_region_radius * 0.5,
                x_max
            ]
            
            for x in sample_x:
                y = self.a * x**2 + self.b * x + self.c
                y_values.append(y)
            
            y_min = min(y_values)
            y_max = max(y_values)
            
            x_center = (x_min + x_max) / 2
            y_center = (y_min + y_max) / 2
            
            x_range = x_max - x_min
            y_range = y_max - y_min
            
            max_range = max(x_range, y_range) * self.padding_factor
            
            optimal_view = {
                'x_min': x_center - max_range / 2,
                'x_max': x_center + max_range / 2,
                'y_min': y_center - max_range / 2,
                'y_max': y_center + max_range / 2,
                'center_x': x_center,
                'center_y': y_center,
                'roots': self.calculate_roots(),
                'vertex': self.calculate_vertex(),
                'mode': 'focus',
                'focus_radius': self.focus_region_radius,
                'visual_weights': self.visual_weights,
                'difficulty_info': difficulty_info
            }
            
            return optimal_view
        
        elif self.mode == 'log_scale':
            vertex_x, vertex_y = self.calculate_vertex()
            
            x_range = max(10.0, self.min_range)
            x_min = vertex_x - x_range / 2
            x_max = vertex_x + x_range / 2
            
            sample_x = [
                vertex_x - 5,
                vertex_x - 2,
                vertex_x,
                vertex_x + 2,
                vertex_x + 5
            ]
            
            raw_y_values = []
            for x in sample_x:
                y = self.a * x**2 + self.b * x + self.c
                raw_y_values.append(y)
                y_values.append(self._transform_y(y, vertex_y))
            
            raw_y_min = min(raw_y_values)
            raw_y_max = max(raw_y_values)
            
            transformed_y_min = min(y_values)
            transformed_y_max = max(y_values)
            
            y_center = (transformed_y_min + transformed_y_max) / 2
            y_range = transformed_y_max - transformed_y_min
            
            max_half = max(x_range / 2, y_range / 2) * self.padding_factor
            
            optimal_view = {
                'x_min': vertex_x - max_half,
                'x_max': vertex_x + max_half,
                'y_min': y_center - max_half,
                'y_max': y_center + max_half,
                'center_x': vertex_x,
                'center_y': y_center,
                'roots': self.calculate_roots(),
                'vertex': self.calculate_vertex(),
                'mode': 'log_scale',
                'log_scale_factor': self.log_scale_factor,
                'visual_weights': self.visual_weights,
                'difficulty_info': difficulty_info,
                'raw_y_range': {
                    'min': raw_y_min,
                    'max': raw_y_max
                }
            }
            
            return optimal_view
        
        else:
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
                'vertex': self.calculate_vertex(),
                'mode': 'standard',
                'visual_weights': self.visual_weights,
                'difficulty_info': difficulty_info
            }
            
            return optimal_view
    
    def generate_parabola_points(self, x_min, x_max, num_points=200):
        self.calculate_visual_weights()
        
        points = []
        
        critical_x = [p[0] for p in self.calculate_critical_points()]
        critical_x.sort()
        
        dynamic_x = []
        
        for i in range(num_points // 2):
            t = i / (num_points // 2 - 1)
            x = x_min + t * (x_max - x_min)
            dynamic_x.append(x)
        
        for cx in critical_x:
            if x_min <= cx <= x_max:
                for offset in [-0.5, -0.2, -0.1, 0, 0.1, 0.2, 0.5]:
                    x = cx + offset
                    if x_min <= x <= x_max:
                        dynamic_x.append(x)
        
        if len(self.critical_regions) > 0:
            vertex_x = self.calculate_vertex()[0]
            for i in range(50):
                offset = (i - 25) * 0.1
                x = vertex_x + offset
                if x_min <= x <= x_max:
                    dynamic_x.append(x)
        
        dynamic_x = sorted(list(set(dynamic_x)))
        
        vertex_y = self.calculate_vertex()[1]
        
        for x in dynamic_x:
            raw_y = self.a * x**2 + self.b * x + self.c
            
            if self.mode == 'log_scale':
                display_y = self._transform_y(raw_y, vertex_y)
            else:
                display_y = raw_y
            
            visual_weight = self.get_visual_weight_at(x)
            
            points.append({
                'x': x,
                'y': display_y,
                'raw_y': raw_y,
                'visual_weight': visual_weight
            })
        
        points.sort(key=lambda p: p['x'])
        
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

class BCIAnalyzer:
    def __init__(self):
        self.baseline_alpha = 0.5
        self.baseline_beta = 0.3
        self.baseline_theta = 0.2
        self.baseline_gamma = 0.1
        
        self.cognitive_load_threshold = 0.7
        self.confusion_threshold = 0.5
        self.attention_low_threshold = 0.3
        
        self.history_window = 50
        self.attention_history = []
        self.confusion_history = []
        self.cognitive_load_history = []
        
        self.alpha_beta_ratio_history = []
        self.beta_theta_ratio_history = []
        
        self.interaction_heatmap = defaultdict(lambda: {
            'attention': 0.0,
            'confusion': 0.0,
            'dwell_time': 0.0,
            'interactions': 0
        })
        
        self.current_cognitive_state = 'neutral'
        self.state_confidence = 0.5
        self.state_start_time = time.time()
        
        self.confusion_contexts = {
            'complex_roots': 0.0,
            'large_coefficients': 0.0,
            'vertex_understanding': 0.0,
            'asymptotic_behavior': 0.0
        }
    
    def reset_baseline(self, alpha=0.5, beta=0.3, theta=0.2, gamma=0.1):
        self.baseline_alpha = alpha
        self.baseline_beta = beta
        self.baseline_theta = theta
        self.baseline_gamma = gamma
        
        self.attention_history = []
        self.confusion_history = []
        self.cognitive_load_history = []
        self.alpha_beta_ratio_history = []
        self.beta_theta_ratio_history = []
    
    def analyze_eeg_band_power(self, alpha, beta, theta, delta=0.1, gamma=0.1):
        total = alpha + beta + theta + delta + gamma
        if total == 0:
            total = 1
        
        alpha_normalized = alpha / total
        beta_normalized = beta / total
        theta_normalized = theta / total
        gamma_normalized = gamma / total
        
        alpha_beta_ratio = alpha_normalized / max(beta_normalized, 0.01)
        beta_theta_ratio = beta_normalized / max(theta_normalized, 0.01)
        
        self.alpha_beta_ratio_history.append(alpha_beta_ratio)
        self.beta_theta_ratio_history.append(beta_theta_ratio)
        
        if len(self.alpha_beta_ratio_history) > self.history_window:
            self.alpha_beta_ratio_history = self.alpha_beta_ratio_history[-self.history_window:]
            self.beta_theta_ratio_history = self.beta_theta_ratio_history[-self.history_window:]
        
        attention_score = self._calculate_attention(beta_normalized, alpha_normalized, gamma_normalized)
        
        confusion_score = self._calculate_confusion(alpha_beta_ratio, theta_normalized, beta_theta_ratio)
        
        cognitive_load = self._calculate_cognitive_load(beta_normalized, theta_normalized, gamma_normalized)
        
        meditation_score = self._calculate_meditation(alpha_normalized, theta_normalized)
        
        engagement_score = self._calculate_engagement(beta_normalized, gamma_normalized, theta_normalized)
        
        self.attention_history.append(attention_score)
        self.confusion_history.append(confusion_score)
        self.cognitive_load_history.append(cognitive_load)
        
        if len(self.attention_history) > self.history_window:
            self.attention_history = self.attention_history[-self.history_window:]
            self.confusion_history = self.confusion_history[-self.history_window:]
            self.cognitive_load_history = self.cognitive_load_history[-self.history_window:]
        
        new_state, confidence = self._detect_cognitive_state(
            attention_score, confusion_score, cognitive_load, engagement_score
        )
        
        if new_state != self.current_cognitive_state:
            self.current_cognitive_state = new_state
            self.state_confidence = confidence
            self.state_start_time = time.time()
        
        return {
            'attention_score': float(attention_score),
            'meditation_score': float(meditation_score),
            'confusion_score': float(confusion_score),
            'cognitive_load': float(cognitive_load),
            'engagement_score': float(engagement_score),
            'alpha_beta_ratio': float(alpha_beta_ratio),
            'beta_theta_ratio': float(beta_theta_ratio),
            'cognitive_state': self.current_cognitive_state,
            'state_confidence': float(self.state_confidence),
            'state_duration': float(time.time() - self.state_start_time)
        }
    
    def _calculate_attention(self, beta, alpha, gamma):
        beta_factor = beta / max(self.baseline_beta, 0.01)
        alpha_factor = alpha / max(self.baseline_alpha, 0.01)
        gamma_factor = gamma / max(self.baseline_gamma, 0.01)
        
        attention = 0.5 * beta_factor + 0.3 * gamma_factor - 0.2 * alpha_factor
        attention = max(0.0, min(1.0, attention))
        
        return attention
    
    def _calculate_confusion(self, alpha_beta_ratio, theta, beta_theta_ratio):
        high_alpha_beta = alpha_beta_ratio > 2.0
        high_theta = theta > 0.3
        low_beta_theta = beta_theta_ratio < 1.0
        
        confusion = 0.0
        
        if high_alpha_beta:
            confusion += 0.4
        if high_theta:
            confusion += 0.35
        if low_beta_theta:
            confusion += 0.25
        
        if len(self.confusion_history) >= 5:
            recent_confusion = sum(self.confusion_history[-5:]) / 5
            confusion = confusion * 0.6 + recent_confusion * 0.4
        
        return max(0.0, min(1.0, confusion))
    
    def _calculate_cognitive_load(self, beta, theta, gamma):
        beta_theta_ratio = beta / max(theta, 0.01)
        
        if beta_theta_ratio > 1.5:
            load = 0.3
        elif beta_theta_ratio > 1.0:
            load = 0.5
        elif beta_theta_ratio > 0.5:
            load = 0.7
        else:
            load = 0.9
        
        gamma_factor = gamma / max(self.baseline_gamma, 0.01)
        if gamma_factor > 1.5:
            load = max(0.2, load - 0.2)
        
        return max(0.0, min(1.0, load))
    
    def _calculate_meditation(self, alpha, theta):
        alpha_factor = alpha / max(self.baseline_alpha, 0.01)
        theta_factor = theta / max(self.baseline_theta, 0.01)
        
        meditation = 0.6 * alpha_factor + 0.4 * theta_factor
        meditation = max(0.0, min(1.0, meditation))
        
        return meditation
    
    def _calculate_engagement(self, beta, gamma, theta):
        beta_factor = beta / max(self.baseline_beta, 0.01)
        gamma_factor = gamma / max(self.baseline_gamma, 0.01)
        theta_factor = theta / max(self.baseline_theta, 0.01)
        
        engagement = 0.5 * beta_factor + 0.35 * gamma_factor - 0.15 * theta_factor
        engagement = max(0.0, min(1.0, engagement))
        
        return engagement
    
    def _detect_cognitive_state(self, attention, confusion, cognitive_load, engagement):
        if confusion > self.confusion_threshold and attention < self.attention_low_threshold:
            return 'confused', min(0.9, confusion * 1.2)
        
        if cognitive_load > self.cognitive_load_threshold and attention > 0.5:
            return 'high_load', min(0.9, cognitive_load * 1.1)
        
        if attention > 0.7 and engagement > 0.6:
            return 'focused', min(0.9, (attention + engagement) / 2)
        
        if attention < 0.3 and engagement < 0.3:
            return 'distracted', min(0.9, 1.0 - attention)
        
        return 'neutral', 0.5
    
    def record_interaction(self, x, y, interaction_type, duration=0.1, target=None):
        key = (round(x, 1), round(y, 1))
        
        self.interaction_heatmap[key]['interactions'] += 1
        self.interaction_heatmap[key]['dwell_time'] += duration
        
        if interaction_type == 'hover':
            self.interaction_heatmap[key]['attention'] += 0.1
        elif interaction_type == 'click' or interaction_type == 'grab':
            self.interaction_heatmap[key]['attention'] += 0.3
        elif interaction_type == 'error':
            self.interaction_heatmap[key]['confusion'] += 0.4
        elif interaction_type == 'repeat':
            self.interaction_heatmap[key]['confusion'] += 0.3
            self.interaction_heatmap[key]['attention'] += 0.15
        
        if target:
            if target == 'complex_roots' or target == 'complex_root':
                self.confusion_contexts['complex_roots'] += 0.2
            elif target == 'vertex':
                self.confusion_contexts['vertex_understanding'] += 0.1
            elif target == 'coefficient_a':
                self.confusion_contexts['asymptotic_behavior'] += 0.15
        
        return key
    
    def generate_heatmap(self, question_index=0, user_id=None):
        heatmap_data = []
        
        for (x, y), data in self.interaction_heatmap.items():
            total_interactions = data['interactions']
            if total_interactions == 0:
                continue
            
            attention_density = min(1.0, data['attention'] / max(total_interactions, 1))
            confusion_density = min(1.0, data['confusion'] / max(total_interactions, 1))
            
            heatmap_data.append({
                'x': float(x),
                'y': float(y),
                'attention_density': float(attention_density),
                'confusion_density': float(confusion_density),
                'dwell_time': float(data['dwell_time']),
                'interaction_count': total_interactions
            })
        
        hotspots = []
        for point in heatmap_data:
            hotspot_score = point['confusion_density'] * 2 + point['attention_density']
            if hotspot_score > 0.5:
                hotspots.append({
                    **point,
                    'hotspot_score': float(hotspot_score)
                })
        
        hotspots.sort(key=lambda x: x['hotspot_score'], reverse=True)
        
        return {
            'heatmap_data': heatmap_data,
            'hotspots': hotspots[:10],
            'summary': {
                'total_points': len(heatmap_data),
                'hotspot_count': len(hotspots),
                'avg_attention': sum(p['attention_density'] for p in heatmap_data) / max(len(heatmap_data), 1),
                'avg_confusion': sum(p['confusion_density'] for p in heatmap_data) / max(len(heatmap_data), 1)
            }
        }
    
    def detect_confusion_context(self, a, b, c, discriminant):
        contexts = []
        
        if discriminant < 0:
            if self.confusion_contexts['complex_roots'] > 0.5:
                contexts.append({
                    'type': 'complex_roots',
                    'confidence': float(self.confusion_contexts['complex_roots']),
                    'recommendation': 'show_riemann_surface',
                    'description': '学生在复数根区域产生困惑，建议展示黎曼曲面辅助理解'
                })
        
        if abs(a) > 5:
            if self.confusion_contexts['asymptotic_behavior'] > 0.4:
                contexts.append({
                    'type': 'large_coefficient',
                    'confidence': float(self.confusion_contexts['asymptotic_behavior']),
                    'recommendation': 'animate_asymptotic',
                    'description': '学生在大系数抛物线区域产生困惑，建议动画展示渐近行为'
                })
        
        if self.confusion_contexts['vertex_understanding'] > 0.5:
            contexts.append({
                'type': 'vertex_confusion',
                'confidence': float(self.confusion_contexts['vertex_understanding']),
                'recommendation': 'highlight_vertex',
                'description': '学生对顶点概念产生困惑，建议高亮顶点并说明其意义'
            })
        
        return contexts
    
    def get_smart_recommendation(self, a, b, c, discriminant):
        recommendations = []
        
        confusion_contexts = self.detect_confusion_context(a, b, c, discriminant)
        
        for context in confusion_contexts:
            if context['confidence'] > 0.5:
                recommendations.append(context)
        
        if len(self.confusion_history) >= 10:
            avg_confusion = sum(self.confusion_history[-10:]) / 10
            avg_attention = sum(self.attention_history[-10:]) / 10
            
            if avg_confusion > 0.6 and avg_attention < 0.4:
                recommendations.append({
                    'type': 'general_confusion',
                    'confidence': float(avg_confusion),
                    'recommendation': 'step_by_step_guidance',
                    'description': '检测到普遍困惑状态，建议提供分步指导'
                })
        
        if len(self.cognitive_load_history) >= 10:
            avg_load = sum(self.cognitive_load_history[-10:]) / 10
            
            if avg_load > 0.8:
                recommendations.append({
                    'type': 'cognitive_overload',
                    'confidence': float(avg_load),
                    'recommendation': 'simplify_problem',
                    'description': '检测到认知过载，建议简化问题或提供更多提示'
                })
        
        recommendations.sort(key=lambda x: x['confidence'], reverse=True)
        
        return recommendations
    
    def clear_history(self):
        self.attention_history = []
        self.confusion_history = []
        self.cognitive_load_history = []
        self.alpha_beta_ratio_history = []
        self.beta_theta_ratio_history = []
        self.interaction_heatmap.clear()
        
        for key in self.confusion_contexts:
            self.confusion_contexts[key] = 0.0
        
        self.current_cognitive_state = 'neutral'
        self.state_confidence = 0.5
        self.state_start_time = time.time()

bci_analyzer = BCIAnalyzer()

user_bci_sessions = defaultdict(lambda: {
    'analyzer': BCIAnalyzer(),
    'current_question': 0,
    'session_start': time.time()
})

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
    
    session = session_manager.remove_session(socket_id)
    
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
    
    session = session_manager.create_session(user_id, socket_id)
    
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
    print(f"[SessionManager] Session created: user_id={user_id}, sid={socket_id}")
    
    emit('authenticated', {
        'success': True,
        'user_id': user_id,
        'message': '认证成功',
        'current_question_index': user.current_question_index or 0,
        'session_info': {
            'created_at': session.created_at,
            'is_new': True
        }
    })

@socketio.on('get_question')
def handle_get_question(data):
    socket_id = request.sid
    user_id = data.get('user_id')
    question_index = data.get('question_index', 0)
    
    if not user_id:
        emit('question_error', {'message': '用户ID不能为空'})
        return
    
    session = session_manager.get_session_by_sid(socket_id)
    if not session:
        session = session_manager.create_session(user_id, socket_id)
    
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
    
    a = question.get('a', 1)
    b = question.get('b', 0)
    c = question.get('c', 0)
    
    coord_result = coordinate_service.calculate_optimal_view(a, b, c, use_cache=True)
    
    question['optimal_view'] = coord_result['optimal_view']
    question['graph_points'] = coord_result['graph_points']
    question['view_cached'] = coord_result.get('cached', False)
    
    session.set_current_question(question)
    session.current_question_index = question_index
    
    if coord_result.get('cached'):
        print(f"[CoordinateService] Cache HIT: a={a}, b={b}, c={c}")
    else:
        print(f"[CoordinateService] Cache MISS: a={a}, b={b}, c={c}")
    
    emit('question', {
        'success': True,
        'question': question,
        'question_index': question_index,
        'start_time': time.time(),
        'view_mode': coord_result['optimal_view'].get('mode', 'standard'),
        'view_cached': coord_result.get('cached', False)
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
    
    coord_result = coordinate_service.calculate_optimal_view(a, b, c, use_cache=True)
    
    is_cached = coord_result.get('cached', False)
    if is_cached:
        print(f"[CoordinateService] Cache HIT: a={a}, b={b}, c={c}")
    else:
        print(f"[CoordinateService] Cache MISS: a={a}, b={b}, c={c}")
    
    emit('optimal_view', {
        'success': True,
        'optimal_view': coord_result['optimal_view'],
        'graph_points': coord_result['graph_points'],
        'cached': is_cached,
        'view_mode': coord_result['optimal_view'].get('mode', 'standard')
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
    
    session = session_manager.get_session_by_sid(socket_id)
    if session:
        session.current_coefficients = {'a': a, 'b': b, 'c': c}
        session.record_interaction('drag', {'a': a, 'b': b, 'c': c})
    
    coord_result = coordinate_service.calculate_optimal_view(a, b, c, use_cache=True)
    
    emit('drag_updated', {
        'success': True,
        'a': a,
        'b': b,
        'c': c,
        'optimal_view': coord_result['optimal_view'],
        'graph_points': coord_result['graph_points'],
        'cached': coord_result.get('cached', False),
        'view_mode': coord_result['optimal_view'].get('mode', 'standard')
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

@socketio.on('bci_data')
def handle_bci_data(data):
    socket_id = request.sid
    
    session = session_manager.get_session_by_sid(socket_id)
    if not session:
        return
    
    user_id = session.user_id
    analyzer = session.bci_analyzer
    
    alpha = data.get('alpha', 0.5)
    beta = data.get('beta', 0.3)
    theta = data.get('theta', 0.2)
    delta = data.get('delta', 0.1)
    gamma = data.get('gamma', 0.1)
    
    attention_score = data.get('attention_score')
    meditation_score = data.get('meditation_score')
    
    if attention_score is not None:
        beta = 0.3 + (attention_score - 0.5) * 0.4
        alpha = 0.5 - (attention_score - 0.5) * 0.3
    
    analysis = analyzer.analyze_eeg_band_power(alpha, beta, theta, delta, gamma)
    
    db_session = db.session
    try:
        bci_record = BCIData(
            user_id=user_id,
            question_index=session.current_question_index,
            attention_score=analysis['attention_score'],
            meditation_score=analysis['meditation_score'],
            alpha_power=alpha,
            beta_power=beta,
            theta_power=theta,
            delta_power=delta,
            gamma_power=gamma,
            cognitive_load=analysis['cognitive_load'],
            confusion_score=analysis['confusion_score'],
            engagement_score=analysis['engagement_score']
        )
        db_session.add(bci_record)
        db_session.commit()
    except Exception as e:
        print(f"[BCI] Error saving BCI data: {e}")
        db_session.rollback()
    
    session.record_interaction('bci_data', {
        'attention': analysis['attention_score'],
        'confusion': analysis['confusion_score'],
        'cognitive_state': analyzer.current_cognitive_state
    })
    
    emit('bci_analysis', {
        'success': True,
        'analysis': analysis,
        'cognitive_state': analyzer.current_cognitive_state,
        'session_duration': session.get_duration(),
        'timestamp': time.time()
    })

@socketio.on('interaction_record')
def handle_interaction_record(data):
    socket_id = request.sid
    
    session = session_manager.get_session_by_sid(socket_id)
    if not session:
        return
    
    analyzer = session.bci_analyzer
    
    x = data.get('x', 0.0)
    y = data.get('y', 0.0)
    interaction_type = data.get('type', 'hover')
    duration = data.get('duration', 0.1)
    target = data.get('target')
    
    key = analyzer.record_interaction(x, y, interaction_type, duration, target)
    
    session.record_interaction(interaction_type, {
        'x': x,
        'y': y,
        'target': target,
        'duration': duration
    })
    
    emit('interaction_recorded', {
        'success': True,
        'key': list(key) if isinstance(key, tuple) else key,
        'timestamp': time.time()
    })

@socketio.on('get_cognitive_state')
def handle_get_cognitive_state(data):
    socket_id = request.sid
    
    session = session_manager.get_session_by_sid(socket_id)
    if not session:
        emit('cognitive_state', {
            'success': False,
            'message': '用户未认证'
        })
        return
    
    analyzer = session.bci_analyzer
    
    emit('cognitive_state', {
        'success': True,
        'state': analyzer.current_cognitive_state,
        'confidence': analyzer.state_confidence,
        'state_duration': time.time() - analyzer.state_start_time,
        'attention_history': analyzer.attention_history[-10:] if analyzer.attention_history else [],
        'confusion_history': analyzer.confusion_history[-10:] if analyzer.confusion_history else [],
        'session_info': {
            'created_at': session.created_at,
            'duration': session.get_duration(),
            'question_index': session.current_question_index
        }
    })

@socketio.on('get_heatmap')
def handle_get_heatmap(data):
    socket_id = request.sid
    
    session = session_manager.get_session_by_sid(socket_id)
    if not session:
        emit('heatmap', {
            'success': False,
            'message': '用户未认证'
        })
        return
    
    analyzer = session.bci_analyzer
    user_id = session.user_id
    question_index = data.get('question_index', session.current_question_index)
    
    heatmap = analyzer.generate_heatmap(question_index, user_id)
    
    emit('heatmap', {
        'success': True,
        **heatmap,
        'session_info': {
            'question_index': session.current_question_index,
            'duration': session.get_duration()
        }
    })

@socketio.on('get_recommendation')
def handle_get_recommendation(data):
    socket_id = request.sid
    
    session = session_manager.get_session_by_sid(socket_id)
    if not session:
        emit('recommendation', {
            'success': False,
            'message': '用户未认证'
        })
        return
    
    user_id = session.user_id
    analyzer = session.bci_analyzer
    
    a = data.get('a', 1.0)
    b = data.get('b', 0.0)
    c = data.get('c', 0.0)
    discriminant = data.get('discriminant', b * b - 4 * a * c)
    
    recommendations = analyzer.get_smart_recommendation(a, b, c, discriminant)
    
    db_session = db.session
    for rec in recommendations:
        try:
            log = RecommendationLog(
                user_id=user_id,
                question_index=session.current_question_index,
                trigger_condition=rec.get('type', 'unknown'),
                recommendation_type=rec.get('recommendation', 'none'),
                recommendation_content=rec.get('description', ''),
                confidence=rec.get('confidence', 0.0)
            )
            db_session.add(log)
        except Exception as e:
            print(f"[BCI] Error saving recommendation log: {e}")
    
    try:
        db_session.commit()
    except Exception as e:
        print(f"[BCI] Error committing recommendation log: {e}")
        db_session.rollback()
    
    session.record_interaction('recommendation_triggered', {
        'a': a, 'b': b, 'c': c,
        'recommendations': recommendations
    })
    
    emit('recommendation', {
        'success': True,
        'recommendations': recommendations,
        'cognitive_state': {
            'state': analyzer.current_cognitive_state,
            'confidence': analyzer.state_confidence
        },
        'session_info': {
            'created_at': session.created_at,
            'duration': session.get_duration(),
            'question_index': session.current_question_index
        },
        'timestamp': time.time()
    })

@socketio.on('set_question_context')
def handle_set_question_context(data):
    socket_id = request.sid
    
    session = session_manager.get_session_by_sid(socket_id)
    if not session:
        emit('context_set', {
            'success': False,
            'message': '用户未认证'
        })
        return
    
    question_index = data.get('question_index', 0)
    a = data.get('a')
    b = data.get('b')
    c = data.get('c')
    
    session.current_question_index = question_index
    
    if a is not None and b is not None and c is not None:
        session.current_coefficients = {'a': a, 'b': b, 'c': c}
        
        coord_result = coordinate_service.calculate_optimal_view(a, b, c, use_cache=True)
        
        emit('context_set', {
            'success': True,
            'question_index': question_index,
            'view_mode': coord_result['optimal_view'].get('mode', 'standard'),
            'view_cached': coord_result.get('cached', False)
        })
    else:
        emit('context_set', {
            'success': True,
            'question_index': question_index
        })

@app.route('/api/bci/status', methods=['GET'])
def get_bci_status():
    session_stats = session_manager.get_stats()
    cache_stats = coordinate_service.get_cache_stats()
    
    return jsonify({
        'success': True,
        'bci_enabled': True,
        'numpy_available': HAS_NUMPY,
        'message': 'BCI分析系统已就绪',
        'session_manager': session_stats,
        'coordinate_cache': cache_stats
    })

@app.route('/api/bci/simulate', methods=['POST'])
def simulate_bci_data():
    data = request.get_json()
    user_id = data.get('user_id', 'simulated_user')
    
    session = session_manager.get_session_by_user_id(user_id)
    if not session:
        import uuid
        session = session_manager.create_session(user_id, str(uuid.uuid4()))
    
    analyzer = session.bci_analyzer
    
    base_attention = data.get('base_attention', 0.5)
    
    discriminant = data.get('discriminant')
    a = data.get('a', 1)
    b = data.get('b', 0)
    c = data.get('c', 0)
    
    if discriminant is None:
        discriminant = b * b - 4 * a * c
    
    if discriminant < -1e-10:
        attention = max(0.0, min(1.0, 0.35))
        confusion = 0.7
    elif abs(discriminant) < 1e-10:
        attention = max(0.0, min(1.0, 0.55))
        confusion = 0.35
    else:
        attention = max(0.0, min(1.0, 0.75))
        confusion = 0.15
    
    a_abs = abs(a)
    if a_abs > 20:
        attention = max(0.2, attention - 0.2)
        confusion = min(0.9, confusion + 0.25)
    elif a_abs > 10:
        attention = max(0.25, attention - 0.15)
        confusion = min(0.85, confusion + 0.2)
    elif a_abs > 5:
        attention = max(0.3, attention - 0.1)
        confusion = min(0.8, confusion + 0.15)
    
    alpha = 0.5 - (attention - 0.5) * 0.3
    beta = 0.3 + (attention - 0.5) * 0.4
    theta = 0.2 + confusion * 0.3
    delta = 0.1 + (1 - attention) * 0.15
    gamma = 0.1 + attention * 0.2
    
    analysis = analyzer.analyze_eeg_band_power(alpha, beta, theta, delta, gamma)
    
    session.current_coefficients = {'a': a, 'b': b, 'c': c}
    session.record_interaction('bci_simulate', {
        'attention': analysis['attention_score'],
        'confusion': analysis['confusion_score'],
        'discriminant': discriminant
    })
    
    return jsonify({
        'success': True,
        'simulated': True,
        'user_id': user_id,
        'attention': analysis['attention_score'],
        'confusion': analysis['confusion_score'],
        'cognitive_state': analyzer.current_cognitive_state,
        'analysis': analysis,
        'difficulty_context': {
            'discriminant': discriminant,
            'discriminant_type': 'complex' if discriminant < -1e-10 else ('repeated' if abs(discriminant) < 1e-10 else 'real'),
            'a': a, 'b': b, 'c': c
        },
        'session_info': {
            'created_at': session.created_at,
            'duration': session.get_duration()
        }
    })

@app.route('/api/admin/sessions', methods=['GET'])
def get_session_stats():
    stats = session_manager.get_stats()
    return jsonify({
        'success': True,
        'stats': stats,
        'timestamp': time.time()
    })

@app.route('/api/admin/cache', methods=['GET'])
def get_cache_stats():
    stats = coordinate_service.get_cache_stats()
    return jsonify({
        'success': True,
        'stats': stats,
        'timestamp': time.time()
    })

@app.route('/api/admin/cache/clear', methods=['POST'])
def clear_cache():
    coordinate_service.clear_cache()
    return jsonify({
        'success': True,
        'message': 'Coordinate cache cleared',
        'timestamp': time.time()
    })

@app.route('/api/admin/sessions/cleanup', methods=['POST'])
def cleanup_timeout_sessions():
    cleaned = session_manager.cleanup_timeout_sessions()
    return jsonify({
        'success': True,
        'cleaned_count': cleaned,
        'timestamp': time.time()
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
