from flask import Flask, render_template, request, jsonify
from flask_sqlalchemy import SQLAlchemy
import hashlib
import random
import math
import time
import uuid
from datetime import datetime

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///math_lab.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)

class User(db.Model):
    id = db.Column(db.String(64), primary_key=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    total_attempts = db.Column(db.Integer, default=0)
    correct_attempts = db.Column(db.Integer, default=0)
    total_time_spent = db.Column(db.Integer, default=0)
    current_question_index = db.Column(db.Integer, default=0)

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
    sqrt_discriminant = math.sqrt(abs(discriminant))
    
    if discriminant > 0:
        solution1 = (-b + sqrt_discriminant) / (2*a)
        solution2 = (-b - sqrt_discriminant) / (2*a)
        solution_type = "real_distinct"
        solution_text = f"两个不同的实根: x₁ = {x1}, x₂ = {x2}"
    elif discriminant == 0:
        solution = -b / (2*a)
        solution_type = "real_equal"
        solution_text = f"一个实根(重根): x = {x1}"
    else:
        real_part = -b / (2*a)
        imaginary_part = sqrt_discriminant / (2*a)
        solution_type = "complex"
        solution_text = f"两个共轭复根: x = {real_part:.2f} ± {imaginary_part:.2f}i"
    
    equation_terms = []
    if a == 1:
        equation_terms.append("x^2")
    elif a == -1:
        equation_terms.append("-x^2")
    else:
        equation_terms.append(f"{a}x^2")
    
    if b != 0:
        if b == 1:
            equation_terms.append("+ x")
        elif b == -1:
            equation_terms.append("- x")
        elif b > 0:
            equation_terms.append(f"+ {b}x")
        else:
            equation_terms.append(f"- {abs(b)}x")
    
    if c != 0:
        if c > 0:
            equation_terms.append(f"+ {c}")
        else:
            equation_terms.append(f"- {abs(c)}")
    
    equation_plain = " ".join(equation_terms) + " = 0"
    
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
    
    x_range = max(abs(x1), abs(x2), 5) + 3
    y_values = []
    x_points = []
    step = x_range * 2 / 100
    
    for i in range(-50, 51):
        x = i * step
        y = a * x**2 + b * x + c
        x_points.append(x)
        y_values.append(y)
    
    if solution_type == "real_equal":
        real_roots = [float(x1)]
    elif solution_type == "real_distinct":
        real_roots = [float(x1), float(x2)]
    else:
        real_roots = []
    
    return {
        "type": "quadratic_equation",
        "equation_plain": equation_plain,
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
        "graph_data": {
            "x_min": -x_range,
            "x_max": x_range,
            "x_points": x_points,
            "y_values": y_values
        }
    }

def generate_question(user_id, question_index=0, question_type="quadratic"):
    seed = get_deterministic_seed(user_id, question_index)
    
    if question_type == "quadratic":
        return generate_quadratic_equation(seed)
    else:
        return generate_quadratic_equation(seed)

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
        "visitor_id": visitor_id
    })

@app.route('/api/get_question', methods=['POST'])
def get_question():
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
    
    question = generate_question(user_id, question_index)
    
    return jsonify({
        "success": True,
        "question": question,
        "question_index": question_index,
        "start_time": time.time()
    })

@app.route('/api/submit_answer', methods=['POST'])
def submit_answer():
    data = request.get_json()
    user_id = data.get('user_id', '').strip()
    question_index = data.get('question_index', 0)
    answer_x1 = data.get('answer_x1')
    answer_x2 = data.get('answer_x2')
    start_time = data.get('start_time')
    
    if not user_id:
        return jsonify({"success": False, "message": "用户ID不能为空"})
    
    question = generate_question(user_id, question_index)
    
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
        "error_x1": result["error_x1"],
        "error_x2": result["error_x2"],
        "time_spent": time_spent
    })

@app.route('/api/user_stats', methods=['GET'])
def user_stats():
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

with app.app_context():
    db.create_all()

if __name__ == '__main__':
    app.run(debug=False, host='0.0.0.0', port=5000)
