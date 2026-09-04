from flask import Flask, request, jsonify
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
import psycopg
from psycopg_pool import ConnectionPool
from psycopg.rows import dict_row
import os
import jwt
import datetime
from functools import wraps

app = Flask(__name__)
CORS(app)

SECRET_KEY = os.environ.get('JWT_SECRET', 'vpc_jwt_secret_2026')
DATABASE_URL = os.environ.get('DATABASE_URL', '')
_connection_pool = None

# Seeded once, the first time the machines table is empty. After that,
# machines are managed entirely through the Machines page (add/delete).
DEFAULT_MACHINES = [
    "Unit 1 Flexo Printing",
    "Unit 1 Mamta Cutting",
    "Unit 1 Mamta Zipper Cutting",
    "Unit 2 Flexo Printing",
    "Unit 2 Polygraph",
    "Unit 2 LD Machine - Kabra",
    "Unit 2 Soft LD (SLD) - Rajoo",
    "Unit 2 Mamta Zipper",
    "Unit 2 XL Cutting",
    "Unit 2 Bottom Sealing - Cosmo (Old)",
    "Unit 2 Bottom Sealing - Cosmo (New)",
    "Unit 2 Folding",
    "Unit 2 Slitting",
    "Unit 2 Mamta Cutting (New)",
]

# Text fields the "frequent values" (tally-style) suggestion box supports,
# mapped to their column name. Kept as a whitelist since the column name
# is interpolated into SQL.
SUGGESTION_FIELDS = {
    'job': 'job',
    'description': 'description',
    'operator': 'operator',
    'helper': 'helper',
    'processed_by': 'processed_by',
    'invoice_number': 'invoice_number',
}


class PooledConnection:
    def __init__(self, connection, pool):
        self._connection = connection
        self._pool = pool
        self._returned = False

    def __getattr__(self, name):
        return getattr(self._connection, name)

    def close(self):
        if not self._returned:
            self._pool.putconn(self._connection)
            self._returned = True


def get_conn():
    global _connection_pool
    if _connection_pool is None:
        _connection_pool = ConnectionPool(
            conninfo=DATABASE_URL,
            kwargs={'row_factory': dict_row},
            min_size=1,
            max_size=5,
            timeout=15,
        )
    return PooledConnection(_connection_pool.getconn(), _connection_pool)


def init_db():
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('''CREATE TABLE IF NOT EXISTS entries (
        id SERIAL PRIMARY KEY,
        invoice_number TEXT DEFAULT '',
        entry_date TEXT,
        machine TEXT,
        job TEXT,
        description TEXT DEFAULT '',
        pcs INTEGER,
        weight REAL,
        operator TEXT,
        helper TEXT DEFAULT '',
        processed_by TEXT DEFAULT '',
        shift TEXT DEFAULT '',
        wastage REAL DEFAULT 0
    )''')
    cur.execute('''CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        security_question TEXT DEFAULT '',
        security_answer TEXT DEFAULT ''
    )''')
    cur.execute('''CREATE TABLE IF NOT EXISTS machines (
        id SERIAL PRIMARY KEY,
        name TEXT UNIQUE NOT NULL
    )''')

    cur.execute("SELECT COUNT(*) AS c FROM users WHERE username='admin'")
    if cur.fetchone()['c'] == 0:
        cur.execute('''INSERT INTO users (username, password_hash, security_question, security_answer)
            VALUES (%s,%s,%s,%s)''', (
            'admin',
            generate_password_hash('admin123', method='pbkdf2:sha256'),
            'What is the company name?',
            'venkateswara poly creation'
        ))
        print("Default admin created: username=admin password=admin123")

    cur.execute("SELECT COUNT(*) AS c FROM machines")
    if cur.fetchone()['c'] == 0:
        for m in DEFAULT_MACHINES:
            cur.execute("INSERT INTO machines (name) VALUES (%s) ON CONFLICT (name) DO NOTHING", (m,))

    conn.commit()
    cur.close()
    conn.close()


# Serverless: each cold start gets a fresh process, so this runs again per
# cold start. CREATE TABLE IF NOT EXISTS / ON CONFLICT DO NOTHING make that
# safe and cheap on warm invocations it's skipped entirely.
_initialized = False


@app.before_request
def ensure_init():
    global _initialized
    if not _initialized:
        init_db()
        _initialized = True


def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization', '').replace('Bearer ', '')
        if not token:
            return jsonify({'error': 'Token missing'}), 401
        try:
            jwt.decode(token, SECRET_KEY, algorithms=['HS256'])
        except jwt.ExpiredSignatureError:
            return jsonify({'error': 'Token expired'}), 401
        except jwt.InvalidTokenError:
            return jsonify({'error': 'Invalid token'}), 401
        return f(*args, **kwargs)
    return decorated


# ── FLEXIBLE FIELD LOOKUP ─────────────────────────────────────
# Excel/CSV uploads on the frontend usually turn each column into a JSON
# key based on the sheet's HEADER TEXT (e.g. "Invoice Number", "Invoice No.",
# "InvoiceNo") rather than the exact key this API expects ("invoice_number").
# A plain d.get('invoice_number', '') then silently returns '' even though
# the value was in the uploaded sheet - which is why bulk-uploaded rows
# showed as "successfully added" but came back empty on Edit.
#
# normalize_key() strips everything except letters/numbers and lowercases,
# so "Invoice Number", "invoice_number", "InvoiceNo", and "Invoice No." all
# normalize to a comparable form. get_field() then scans the incoming
# dict's actual keys for a normalized match against any of the accepted
# spellings for a given field, instead of requiring one exact key name.

def normalize_key(s):
    return ''.join(ch for ch in str(s).lower() if ch.isalnum())


FIELD_ALIASES = {
    'invoice_number': ['invoice_number', 'invoicenumber', 'invoiceno', 'invoice_no', 'invoice'],
    'entry_date': ['entry_date', 'entrydate', 'date'],
    'machine': ['machine'],
    'job': ['job'],
    'description': ['description', 'desc'],
    'pcs': ['pcs', 'pieces', 'piece', 'qty', 'quantity'],
    'weight': ['weight', 'wt'],
    'operator': ['operator'],
    'helper': ['helper'],
    'processed_by': ['processed_by', 'processedby'],
    'shift': ['shift'],
    'wastage': ['wastage', 'waste'],
}


def get_field(d, field, default=''):
    wanted = {normalize_key(alias) for alias in FIELD_ALIASES[field]}
    for key, value in d.items():
        if normalize_key(key) in wanted:
            if value is not None and value != '':
                return value
    return default


def entry_values_from_dict(d):
    """Builds the 12 insert/update values for an entries row, matching
    incoming keys flexibly regardless of exact spelling/casing."""
    pcs = get_field(d, 'pcs', None)
    weight = get_field(d, 'weight', None)
    wastage = get_field(d, 'wastage', 0)
    return (
        get_field(d, 'invoice_number', ''),
        get_field(d, 'entry_date', ''),
        get_field(d, 'machine', ''),
        get_field(d, 'job', ''),
        get_field(d, 'description', ''),
        pcs if pcs not in (None, '') else None,
        weight if weight not in (None, '') else None,
        get_field(d, 'operator', ''),
        get_field(d, 'helper', ''),
        get_field(d, 'processed_by', ''),
        get_field(d, 'shift', ''),
        wastage if wastage not in (None, '') else 0,
    )


@app.route("/")
def home():
    return "Backend is running!"


# ── AUTH ──────────────────────────────────────────────────────

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''
    if not username or not password:
        return jsonify({'error': 'Please enter username and password.'}), 400
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT * FROM users WHERE username=%s', (username,))
    user = cur.fetchone()
    cur.close()
    conn.close()
    if not user or not check_password_hash(user['password_hash'], password):
        return jsonify({'error': 'Invalid username or password.'}), 401
    token = jwt.encode({
        'user_id': user['id'],
        'username': user['username'],
        'exp': datetime.datetime.utcnow() + datetime.timedelta(hours=24)
    }, SECRET_KEY, algorithm='HS256')
    return jsonify({'success': True, 'token': token, 'username': user['username']})


@app.route('/api/change-password', methods=['POST'])
@token_required
def change_password():
    token = request.headers.get('Authorization', '').replace('Bearer ', '')
    payload = jwt.decode(token, SECRET_KEY, algorithms=['HS256'])
    data = request.get_json()
    current = data.get('current_password', '')
    new_pass = data.get('new_password', '')
    confirm = data.get('confirm_password', '')
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT * FROM users WHERE id=%s', (payload['user_id'],))
    user = cur.fetchone()
    if not check_password_hash(user['password_hash'], current):
        cur.close()
        conn.close()
        return jsonify({'error': 'Current password is incorrect.'}), 400
    if new_pass != confirm:
        cur.close()
        conn.close()
        return jsonify({'error': 'New passwords do not match.'}), 400
    if len(new_pass) < 6:
        cur.close()
        conn.close()
        return jsonify({'error': 'Password must be at least 6 characters.'}), 400
    cur.execute('UPDATE users SET password_hash=%s WHERE id=%s',
                (generate_password_hash(new_pass, method='pbkdf2:sha256'), payload['user_id']))
    conn.commit()
    cur.close()
    conn.close()
    return jsonify({'success': True})


@app.route('/api/forgot-password/verify', methods=['POST'])
def forgot_verify():
    data = request.get_json()
    username = (data.get('username') or '').strip()
    answer = (data.get('security_answer') or '').strip().lower()
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT * FROM users WHERE username=%s', (username,))
    user = cur.fetchone()
    cur.close()
    conn.close()
    if not user:
        return jsonify({'error': 'Username or security answer is incorrect.'}), 400
    stored = (user['security_answer'] or '').strip().lower()
    if answer != stored:
        return jsonify({'error': 'Username or security answer is incorrect.'}), 400
    reset_token = jwt.encode({
        'user_id': user['id'],
        'purpose': 'reset',
        'exp': datetime.datetime.utcnow() + datetime.timedelta(minutes=15)
    }, SECRET_KEY, algorithm='HS256')
    return jsonify({'success': True, 'reset_token': reset_token})


@app.route('/api/forgot-password/reset', methods=['POST'])
def forgot_reset():
    data = request.get_json()
    reset_token = data.get('reset_token', '')
    new_pass = data.get('new_password', '')
    confirm = data.get('confirm_password', '')
    try:
        payload = jwt.decode(reset_token, SECRET_KEY, algorithms=['HS256'])
    except Exception:
        return jsonify({'error': 'Reset link expired. Please try again.'}), 400
    if new_pass != confirm:
        return jsonify({'error': 'Passwords do not match.'}), 400
    if len(new_pass) < 6:
        return jsonify({'error': 'Password must be at least 6 characters.'}), 400
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('UPDATE users SET password_hash=%s WHERE id=%s',
                (generate_password_hash(new_pass, method='pbkdf2:sha256'), payload['user_id']))
    conn.commit()
    cur.close()
    conn.close()
    return jsonify({'success': True})


# ── DASHBOARD ─────────────────────────────────────────────────

@app.route('/api/dashboard', methods=['GET'])
@token_required
def dashboard():
    from datetime import date
    today = date.today().isoformat()
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT COUNT(*) AS c FROM entries WHERE entry_date=%s', (today,))
    today_count = cur.fetchone()['c']
    cur.execute('SELECT COALESCE(SUM(pcs),0) AS s FROM entries WHERE entry_date=%s', (today,))
    today_pcs = cur.fetchone()['s']
    cur.execute('SELECT COUNT(DISTINCT job) AS c FROM entries')
    active_jobs = cur.fetchone()['c']
    cur.execute('SELECT * FROM entries ORDER BY id DESC LIMIT 8')
    recent = cur.fetchall()
    cur.close()
    conn.close()
    return jsonify({
        'today_count': today_count,
        'today_pcs': today_pcs,
        'active_jobs': active_jobs,
        'recent': [dict(r) for r in recent]
    })


# ── ENTRIES ───────────────────────────────────────────────────

@app.route('/api/entries', methods=['GET'])
@token_required
def get_entries():
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT * FROM entries ORDER BY id DESC')
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return jsonify({'rows': [dict(r) for r in rows]})


@app.route('/api/entries', methods=['POST'])
@token_required
def add_entry():
    d = request.get_json()
    values = entry_values_from_dict(d)
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('''INSERT INTO entries
        (invoice_number,entry_date,machine,job,description,pcs,weight,operator,helper,processed_by,shift,wastage)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)''', values)
    conn.commit()
    cur.close()
    conn.close()
    return jsonify({'success': True})


@app.route('/api/entries/<int:entry_id>', methods=['PUT'])
@token_required
def update_entry(entry_id):
    d = request.get_json()
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT * FROM entries WHERE id=%s', (entry_id,))
    if not cur.fetchone():
        cur.close()
        conn.close()
        return jsonify({'error': 'Entry not found'}), 404
    values = entry_values_from_dict(d)
    cur.execute('''UPDATE entries SET
        invoice_number=%s, entry_date=%s, machine=%s, job=%s, description=%s,
        pcs=%s, weight=%s, operator=%s, helper=%s, processed_by=%s, shift=%s, wastage=%s
        WHERE id=%s''', values + (entry_id,))
    conn.commit()
    cur.close()
    conn.close()
    return jsonify({'success': True})


@app.route('/api/entries/<int:entry_id>', methods=['DELETE'])
@token_required
def delete_entry(entry_id):
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT * FROM entries WHERE id=%s', (entry_id,))
    if not cur.fetchone():
        cur.close()
        conn.close()
        return jsonify({'error': 'Entry not found'}), 404
    cur.execute('DELETE FROM entries WHERE id=%s', (entry_id,))
    conn.commit()
    cur.close()
    conn.close()
    return jsonify({'success': True})


@app.route('/api/entries/bulk', methods=['POST'])
@token_required
def add_entries_bulk():
    data = request.get_json()
    if not isinstance(data, list):
        return jsonify({'error': 'Expected a list of entries'}), 400
    conn = get_conn()
    cur = conn.cursor()
    try:
        cur.executemany('''INSERT INTO entries
            (invoice_number,entry_date,machine,job,description,pcs,weight,operator,helper,processed_by,shift,wastage)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)''', [entry_values_from_dict(d) for d in data])
        conn.commit()
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        cur.close()
        conn.close()
    return jsonify({'success': True, 'count': len(data)})


# ── SEARCH ────────────────────────────────────────────────────

@app.route('/api/search/<field>', methods=['GET'])
@token_required
def search(field):
    allowed = ('operator', 'helper', 'job', 'date', 'processed_by')
    if field not in allowed:
        return jsonify({'error': 'Invalid field'}), 400
    name = request.args.get('name', '') or request.args.get('date', '')
    conn = get_conn()
    cur = conn.cursor()
    if field == 'date':
        cur.execute('SELECT * FROM entries WHERE entry_date=%s ORDER BY id DESC', (name,))
    else:
        cur.execute(f'SELECT * FROM entries WHERE {field} ILIKE %s ORDER BY id DESC', (f'%{name}%',))
    rows = [dict(r) for r in cur.fetchall()]
    stats = {
        'total_pcs': sum(r.get('pcs') or 0 for r in rows),
        'distinct_jobs': len(set(r.get('job', '') for r in rows)),
        'distinct_dates': len(set(r.get('entry_date', '') for r in rows)),
    }
    cur.close()
    conn.close()
    return jsonify({'rows': rows, 'stats': stats})


# ── SUGGESTIONS (frequent values, tally-style) ───────────────────

@app.route('/api/suggestions/<field>', methods=['GET'])
@token_required
def suggestions(field):
    column = SUGGESTION_FIELDS.get(field)
    if not column:
        return jsonify({'error': 'Invalid field'}), 400
    conn = get_conn()
    cur = conn.cursor()
    cur.execute(f'''SELECT {column} AS val, COUNT(*) AS c FROM entries
        WHERE {column} IS NOT NULL AND {column} <> ''
        GROUP BY {column} ORDER BY c DESC, val ASC LIMIT 50''')
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return jsonify({'values': [r['val'] for r in rows]})


# ── MACHINES ──────────────────────────────────────────────────

@app.route('/api/machines', methods=['GET'])
@token_required
def get_machines():
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT id, name FROM machines ORDER BY name')
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return jsonify({'machines': [dict(r) for r in rows]})


@app.route('/api/machines', methods=['POST'])
@token_required
def add_machine():
    data = request.get_json()
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'Machine name is required.'}), 400
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT id FROM machines WHERE LOWER(name)=LOWER(%s)', (name,))
    if cur.fetchone():
        cur.close()
        conn.close()
        return jsonify({'error': 'That machine already exists.'}), 400
    cur.execute('INSERT INTO machines (name) VALUES (%s) RETURNING id, name', (name,))
    row = cur.fetchone()
    conn.commit()
    cur.close()
    conn.close()
    return jsonify({'success': True, 'machine': dict(row)})


@app.route('/api/machines/<int:machine_id>', methods=['DELETE'])
@token_required
def delete_machine(machine_id):
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('SELECT id FROM machines WHERE id=%s', (machine_id,))
    if not cur.fetchone():
        cur.close()
        conn.close()
        return jsonify({'error': 'Machine not found'}), 404
    cur.execute('DELETE FROM machines WHERE id=%s', (machine_id,))
    conn.commit()
    cur.close()
    conn.close()
    return jsonify({'success': True})


# ── JOBS ──────────────────────────────────────────────────────

@app.route('/api/jobs', methods=['GET'])
@token_required
def jobs():
    conn = get_conn()
    cur = conn.cursor()
    cur.execute('''SELECT job, COUNT(*) as entry_count,
        COALESCE(SUM(pcs),0) as total_pcs
        FROM entries GROUP BY job ORDER BY job''')
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return jsonify({'jobs': [dict(r) for r in rows]})


if __name__ == '__main__':
    init_db()
    app.run(debug=True, host='0.0.0.0', port=5000)
