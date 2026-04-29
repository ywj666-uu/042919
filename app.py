from flask import Flask, render_template, request, jsonify
from flask_sqlalchemy import SQLAlchemy
import hashlib
import random
import math
import time
from datetime import datetime

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///quiz_system.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)

class User(db.Model):
    id = db.Column(db.String(64), primary_key=True)
    total_attempts = db.Column(db.Integer, default=0)
    correct_attempts = db.Column(db.Integer, default=0)
    total_time_spent = db.Column(db.Integer, default=0)

class QuizHistory(db.Model):
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.String(64), db.ForeignKey('user.id'), nullable=False)
    question_type = db.Column(db.String(50), nullable=False)
    question_text = db.Column(db.String(500), nullable=False)
    user_answer = db.Column(db.String(100), nullable=True)
    correct_answer = db.Column(db.String(100), nullable=False)
    is_correct = db.Column(db.Boolean, default=False)
    time_spent = db.Column(db.Integer, nullable=True)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

def get_deterministic_seed(user_id):
    hash_value = hashlib.sha256(user_id.encode()).hexdigest()
    return int(hash_value[:16], 16)

def generate_quadratic_equation(seed):
    rng = random.Random(seed)
    
    a = rng.randint(1, 10)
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
        solution_text = f"两个不同的实根: x₁ ≈ {solution1:.2f}, x₂ ≈ {solution2:.2f}"
    elif discriminant == 0:
        solution = -b / (2*a)
        solution_type = "real_equal"
        solution_text = f"一个实根(重根): x ≈ {solution:.2f}"
    else:
        real_part = -b / (2*a)
        imaginary_part = sqrt_discriminant / (2*a)
        solution_type = "complex"
        solution_text = f"两个共轭复根: x ≈ {real_part:.2f} ± {imaginary_part:.2f}i"
    
    equation = f"{a}x²"
    if b > 0:
        equation += f" + {b}x"
    elif b < 0:
        equation += f" - {abs(b)}x"
    if c > 0:
        equation += f" + {c}"
    elif c < 0:
        equation += f" - {abs(c)}"
    equation += " = 0"
    
    return {
        "type": "quadratic_equation",
        "question": f"求解以下一元二次方程:\n{equation}",
        "equation": equation,
        "a": a,
        "b": b,
        "c": c,
        "discriminant": discriminant,
        "solution_type": solution_type,
        "solution_text": solution_text,
        "x1": x1,
        "x2": x2
    }

def generate_question(user_id, question_type="quadratic"):
    seed = get_deterministic_seed(user_id)
    
    if question_type == "quadratic":
        return generate_quadratic_equation(seed)
    else:
        return generate_quadratic_equation(seed)

def check_answer(correct_data, user_answer):
    try:
        if correct_data["solution_type"] == "complex":
            return False, "这是一个复数根问题，系统暂不支持用户输入复数答案"
        
        user_answers = [float(x.strip()) for x in user_answer.replace(",", " ").split()]
        
        if correct_data["solution_type"] == "real_equal":
            correct_solution = correct_data["x1"]
            tolerance = 0.01
            for ua in user_answers:
                if abs(ua - correct_solution) <= tolerance:
                    return True, "答案正确！"
            return False, f"答案错误。正确答案是: {correct_solution:.2f}"
        
        else:
            x1, x2 = correct_data["x1"], correct_data["x2"]
            tolerance = 0.01
            
            correct_count = 0
            for ua in user_answers:
                if abs(ua - x1) <= tolerance or abs(ua - x2) <= tolerance:
                    correct_count += 1
            
            if correct_count >= 2:
                return True, "答案正确！"
            elif correct_count == 1:
                return False, f"部分正确。你只找到了一个根。正确答案是: x₁={x1}, x₂={x2}"
            else:
                return False, f"答案错误。正确答案是: x₁={x1}, x₂={x2}"
                
    except ValueError:
        return False, "答案格式错误，请输入数字，多个答案用空格或逗号分隔"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/get_question', methods=['POST'])
def get_question():
    data = request.get_json()
    user_id = data.get('user_id', '').strip()
    
    if not user_id:
        return jsonify({"success": False, "message": "请输入用户ID"})
    
    question = generate_question(user_id)
    
    return jsonify({
        "success": True,
        "question": question["question"],
        "equation": question["equation"],
        "type": question["type"],
        "start_time": time.time()
    })

@app.route('/api/submit_answer', methods=['POST'])
def submit_answer():
    data = request.get_json()
    user_id = data.get('user_id', '').strip()
    user_answer = data.get('answer', '').strip()
    start_time = data.get('start_time')
    
    if not user_id:
        return jsonify({"success": False, "message": "用户ID不能为空"})
    
    if not user_answer:
        return jsonify({"success": False, "message": "请输入答案"})
    
    question = generate_question(user_id)
    is_correct, message = check_answer(question, user_answer)
    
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
    if is_correct:
        user.correct_attempts += 1
    if time_spent:
        user.total_time_spent += time_spent
    
    history = QuizHistory(
        user_id=user_id,
        question_type=question["type"],
        question_text=question["question"],
        user_answer=user_answer,
        correct_answer=question["solution_text"],
        is_correct=is_correct,
        time_spent=time_spent
    )
    db.session.add(history)
    db.session.commit()
    
    return jsonify({
        "success": True,
        "is_correct": is_correct,
        "message": message,
        "correct_answer": question["solution_text"],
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
            "history": []
        })
    
    history = QuizHistory.query.filter_by(user_id=user_id).order_by(
        QuizHistory.timestamp.desc()
    ).limit(10).all()
    
    history_list = []
    for h in history:
        history_list.append({
            "question_text": h.question_text,
            "user_answer": h.user_answer,
            "correct_answer": h.correct_answer,
            "is_correct": h.is_correct,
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
        "history": history_list
    })

with app.app_context():
    db.create_all()

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
