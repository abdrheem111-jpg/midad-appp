# Khalfoun's maths: SymPy computes, step by step, with the reason for each step in Arabic.
# Claude understands the request and explains; the numbers come from here, never from a guess.
#
# Input is already cleaned by core/math-input.js (only digits, x y z a b c k m n, + - * / ^ ( ) = < >
# <= >= , | . and sqrt sin cos tan log ln abs pi e). It is checked again here before parsing.
# Output: JSON {ok, task, answer, steps:[{expr, why}], check?, line?, roots?, error?}.
# Expressions come out in the plain form the page typesets (core/math-layout.js): 2x^2 - 3x + 1 → ٢س² − ٣س + ١,
# a/b stacked (SymPy's reading: 1/2x is ½·x), √(…) with its brackets, intervals as ]a ، b] (open at a, closed at b).

import json
import re
from decimal import Decimal
from sympy import (Symbol, Integer, Float, Rational, sqrt, sin, cos, tan, log, Abs, pi, E, Eq, S, expand, factor,
                   cancel, together, fraction, solve, Poly, gcd, lcm, simplify, nsimplify, diff, integrate,
                   factor_terms, solveset, Interval, Union, oo, sstr, denom, numer, Mul, Add, Pow, FiniteSet, CRootOf, real_roots, LambertW,
                   preorder_traversal)
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, implicit_multiplication_application, convert_xor, rationalize
from sympy.solvers.inequalities import solve_univariate_inequality
from sympy.core.parameters import distribute

# real unknowns: |x − 3| = 5 and the like are solvable, and complex roots are never shown in class
x, y, z = Symbol('x', real=True), Symbol('y', real=True), Symbol('z', real=True)
PARAMS = {n: Symbol(n) for n in 'abckmn'}
SAFE = re.compile(r'^(?:\d+(?:\.\d+)?|[xyzabckmn]|sqrt|sin|cos|tan|log|ln|abs|pi|e|<=|>=|[-+*/^()=<>,|.\s])+$')
MIXED = re.compile(r'(?<![\d.])(\d+) (\d+)/(\d+)(?![\d.])')  # «3 1/2» is 3 + 1/2 (math-input.js leaves no other two numbers side by side)
T = standard_transformations + (rationalize, implicit_multiplication_application, convert_xor)  # (0.5 is ½ from the start: 2^0.5 is √2, not a rounded number)


def log10(v, evaluate=True):  # (parse_expr(…, evaluate=False) hands the word on to every function)
    return log(v, 10)


GLOBALS = {'__builtins__': {}, 'Integer': Integer, 'Float': Float, 'Rational': Rational, 'Symbol': Symbol,
           'sqrt': sqrt, 'sin': sin, 'cos': cos, 'tan': tan, 'log': log10, 'ln': log, 'Abs': Abs, 'abs': Abs,
           'pi': pi, 'e': E, 'E': E, 'Mul': Mul, 'Add': Add, 'Pow': Pow}  # (the last three for P(…, evaluate=False); SAFE lets no capital in)
# School trigonometry is in degrees («جا ٣٠ = ½»); calculus (derivative, integral) stays in radians.
GLOBALS_DEG = {**GLOBALS, 'sin': lambda v, evaluate=True: sin(v * pi / 180), 'cos': lambda v, evaluate=True: cos(v * pi / 180),
               'tan': lambda v, evaluate=True: tan(v * pi / 180)}
MODE = {'deg': True}
TRIG = re.compile(r'\b(?:sin|cos|tan)\b')
LETTER = re.compile(r'(?<![a-z])[xyzabckmn](?![a-z])')
LOCALS = {'x': x, 'y': y, 'z': z, **PARAMS}


class NotReal(ValueError):
    """A root of a negative number and the like, somewhere in what was written."""


def P(s, evaluate=True):
    s = s.strip()
    if not s or not SAFE.match(s) or '__' in s or ',' in s:  # (a comma left here is a list, never one value)
        raise ValueError('ما فهمت المسألة')
    s = MIXED.sub(r'(\1+\2/\3)', s)
    if re.search(r'\d\s+\d', s):
        raise ValueError('فيها رقمين جنب بعض بدون عملية بينهم')
    s = re.sub(r'\|([^|]+)\|', r'abs(\1)', s)
    e = parse_expr(s, local_dict=dict(LOCALS), global_dict=dict(GLOBALS_DEG if MODE['deg'] else GLOBALS), transformations=T, evaluate=evaluate)
    # 0.5x + 1 = 3 is worked with ½ (no «1.00000000000000» on the board); decimals come back at the end
    if evaluate and '.' in s and hasattr(e, 'has') and e.has(Float):
        e = nsimplify(e, rational=True)
    if evaluate and re.search(r'sqrt|log|ln|\^', s):
        for q in preorder_traversal(P(s, evaluate=False)):
            v = q.doit() if q.is_number else S.Zero
            if v.is_finite and v.is_real is not True and abs(v.evalf(30).as_real_imag()[1]) > 1e-12:
                if isinstance(q, Pow) and q.exp.doit().is_rational and q.exp.doit().q % 2:
                    raise ValueError('الجذر الفردي لعدد سالب: هذي تبي شرح')  # ∛(−8) is −2 in the book, not SymPy's complex root
                raise NotReal('جذر عدد سالب ما له قيمة حقيقية')
    if evaluate and e.free_symbols and e.has(S.ComplexInfinity, S.NaN):
        raise ValueError('المقام صفر')  # «x/0 = 3» was solved as x = 0
    return e


def D(s, checked=False):
    """The problem as the teacher wrote it (2(x+1), not 2x+2), for the first line."""
    if not checked:
        P(s)  # still checked and parsed
    t = MIXED.sub(r'\1~\2/\3', s)
    for a, b in (('sqrt', '√'), ('sin', 'جا'), ('cos', 'جتا'), ('tan', 'ظا'), ('log', 'لو'), ('ln', 'لن'), ('abs', 'مطلق'), ('pi', 'π')):
        t = re.sub(rf'(?<![a-z]){a}(?![a-z])', b, t)  # (with its spaces still there: «sqrt x», «sin x cos x»)
    t = re.sub(r'\s+', '', t).replace('**', '^')
    t = re.sub(r'(?<=[\w)])([-+])', r' \1 ', t)  # binary + and − get spaces; a leading minus stays
    t = re.sub(r'(\d)\*(?=[a-z(π])', r'\1', t).replace('*', '×')
    t = re.sub(r'\^\((\d+)\)(?!\d)', r'^\1', t)  # a typed ² arrives as ^(2): shown as ^2
    return t.replace('~', ' ')


def paren(v):
    v = S(v)
    return f'({F(v)})' if v.is_number and v < 0 else F(v)


def in_degrees(m):
    turn = exact_decimal(Rational(180 * int(m[2] or 1), int(m[4] or 1)))
    if turn is None:
        return m[0]
    return f'{m[1]}({"" if turn == "1" and m[3] else turn}{m[3] or ""}°)'


def F(e):
    """The plain printed form: 2*x**2 → 2x^2, sqrt(3) → √(3)."""
    if isinstance(e, bool):
        return 'صح' if e else 'خطأ'
    s = sstr(e)
    # degrees shown as degrees: sin(pi*x/180) → جا(x°)
    s = re.sub(r'\b(sin|cos|tan)\(pi\*([^()]+)/180\)', r'\1(\2°)', s)
    if MODE['deg']:  # and a number too: ظا(35°), not ظا(7π/36)
        s = re.sub(r'\b(sin|cos|tan)\((?:(\d+)\*)?pi(?:\*([a-z]))?(?:/(\d+))?\)', in_degrees, s)
    s = re.sub(r'\bpi\b', 'π', s)
    s = re.sub(r'log\(([^()]+)\)/log\(10\)', r'لو(\1)', s)  # log base 10 → لو
    s = s.replace('**', '^').replace('sqrt(', '√(').replace('log(', 'لن(')  # natural log → لن
    s = re.sub(r'(?<![a-z])sin\(', 'جا(', s)
    s = re.sub(r'(?<![a-z])cos\(', 'جتا(', s)
    s = re.sub(r'(?<![a-z])tan\(', 'ظا(', s)
    s = re.sub(r'Abs\(([^()]+)\)', r'|\1|', s)  # |x| as in the book (real unknowns give Abs)
    s = re.sub(r'(?<![a-z])sign\(', 'إشارة(', s)
    s = re.sub(r'(\d)\*(?=[a-zπ(√])', r'\1', s)
    s = re.sub(r'([a-zπ)])\*(?=[a-zπ(√])', r'\1', s)
    s = s.replace('*', '×')
    return s


def N(v):
    """A number said in the reasons (Arabic digits are made by the page)."""
    return F(v)


def step(expr, why=''):
    return {'expr': expr, 'why': why}


def exact_decimal(v):
    """A fraction that is a whole decimal, every digit of it (1172839495.5); None when it never ends (1/7) or is too long."""
    v = Rational(v)
    k = next((k for k in range(16) if (v * 10 ** k).is_Integer), None)
    if k is None:
        return None
    t = str(abs(int(v * 10 ** k))).rjust(k + 1, '0')
    return ('-' if v < 0 else '') + (f'{t[:-k]}.{t[-k:]}' if k else t)


def near(v, digits=3):
    """«≈»: three decimals, more for a very small number, never 1e-05."""
    f = float(v)
    t = f'{f:.{digits}f}' if abs(f) >= 0.01 or f == 0 else format(Decimal(f'{f:.2g}'), 'f')
    return t.rstrip('0').rstrip('.') if '.' in t else t


def num_answer(v):
    """An exact value, and its decimal when it is not a whole number."""
    if v in (S.ComplexInfinity, S.NaN) or getattr(v, 'has', lambda *_: False)(S.ComplexInfinity, S.NaN):
        return 'غير معرّفة'  # «ظا ٩٠»: no value
    v = nsimplify(v, rational=True) if v.has(Float) else v
    s = F(v)
    if v.is_number and (v.has(CRootOf, LambertW) or len(s) > 60):
        return f'≈ {near(v)}'  # a root with no form worth writing: its value only
    if v.is_number and not v.is_integer and v.is_real:
        s += f' ≈ {near(v)}'
    return s


def over(p, q):
    """«p / q» as the page stacks it: a fraction, a product, a sum or a negative divisor gets its brackets («3 / 1/2» reads (3/1)/2)."""
    def part(v, top):
        v = S(v)
        alone = (v.is_Integer and (top or v >= 0)) or v.is_Symbol or v == pi or (isinstance(v, Pow) and v.exp == S.Half and v.base.is_Integer)
        return F(v) if alone else f'({F(v)})'
    return f'{part(p, True)} / {part(q, False)}'


def equals(var, v):
    """«x = 1/2 ≈ 0.5», or «x ≈ 1.532» when only its value is worth writing."""
    s = num_answer(v)
    return f'{F(var)} {s}' if s.startswith('≈') else f'{F(var)} = {s}'


# ------------------------------------------------------------------ equations

def linear_steps(lhs, rhs, var):
    steps = []
    a1, b1 = Poly(lhs, var).all_coeffs() if Poly(lhs, var).degree() == 1 else (0, lhs)
    a2, b2 = Poly(rhs, var).all_coeffs() if Poly(rhs, var).degree() == 1 else (0, rhs)
    a1, b1, a2, b2 = map(S, (a1, b1, a2, b2))
    A = a1 - a2
    if a2 != 0:
        why = f'نطرح {F(a2 * var)} من الطرفين' if a2 > 0 else f'نضيف {F(-a2 * var)} للطرفين'
        steps.append(step(f'{F(A * var + b1)} = {F(b2)}', why))
    if b1 != 0:
        why = f'نطرح {N(b1)} من الطرفين' if b1 > 0 else f'نضيف {N(-b1)} للطرفين'
        steps.append(step(f'{F(A * var)} = {F(b2)} {"-" if b1 > 0 else "+"} {N(abs(b1))}', why))
        steps.append(step(f'{F(A * var)} = {F(b2 - b1)}', 'نبسّط'))
    B = b2 - b1
    if A == 0:
        return steps, ('كل الأعداد حلول' if B == 0 else 'ما لها حل'), []
    if A != 1:
        steps.append(step(f'{F(var)} = {over(B, A)}', f'نقسم الطرفين على {N(A)}'))
    val = B / A
    if not steps or steps[-1]['expr'] != f'{F(var)} = {num_answer(val)}':
        steps.append(step(f'{F(var)} = {num_answer(val)}', 'الحل'))
    else:
        steps[-1]['why'] = 'الحل'
    return steps, f'{F(var)} = {num_answer(val)}', [val]


def clear_denominators(lhs, rhs, var):
    """Fractions in the equation: multiply both sides by the common denominator first."""
    dens = [denom(t) for side in (lhs, rhs) for t in Add.make_args(expand(side))]
    L = 1
    for d in dens:
        L = lcm(L, d)
    if L == 1 or L.has(var):
        return lhs, rhs, None
    return expand(lhs * L), expand(rhs * L), L


def forbidden(text, var):
    """The real values that make a denominator of the problem, as it was written, zero (x²/x: 0), even when it cancels."""
    out = []
    for q in preorder_traversal(P(text, evaluate=False)):
        if isinstance(q, Pow) and q.exp.is_number and q.exp.doit().is_negative and q.base.has(var):
            under = q.base.doit()
            if under == 0:
                raise ValueError('المقام صفر')
            out += [r for r in solve(under, var) if r.is_real and r not in out]
    return sorted(out, key=lambda r: float(r))


def never_or_always(lhs, rhs, shown, steps, var, bad):
    """The unknown goes away: «3 = 5», no number solves it; «2 = 2», every number does. None when it does not go away."""
    if not (lhs.is_rational_function(var) and rhs.is_rational_function(var)):
        if simplify(lhs - rhs) == 0:
            raise ValueError('الطرفين متساويين دايماً، وهذي تبي شرح')
        return None
    d = cancel(together(lhs - rhs))
    if d.has(var):
        return None
    if d.free_symbols:
        raise ValueError('ما فهمت أي حرف هو المجهول')
    if bad:
        steps.append(step('، '.join(f'{F(var)} ≠ {num_answer(r)}' for r in bad), 'شرط: المقام ما يساوي صفر'))
    el, er = expand(lhs), expand(rhs)
    if not (el.is_polynomial(var) and er.is_polynomial(var)):
        el, er = cancel(together(lhs)), cancel(together(rhs))
    if f'{F(el)} = {F(er)}' != shown:
        steps.append(step(f'{F(el)} = {F(er)}', 'نفك الأقواس ونرتّب' if '(' in shown else 'نرتّب'))
    same = el - el.as_independent(var, as_Add=True)[0]
    if same != 0 and not (er - same).has(var):
        steps.append(step(f'{F(el - same)} = {F(er - same)}', f'نحذف {F(same)} من الطرفين لأنه نفسه فيهم'))
    elif same != 0:
        steps.append(step(f'{F(d)} = 0', 'ننقل كل شي لطرف واحد ونبسّط'))
    ans = 'كل الأعداد حلول' if d == 0 else 'ما لها حل'
    steps.append(step(ans, 'كلام صحيح دايماً، فأي عدد يحققها' if d == 0 else 'كلام غير صحيح، فما فيه عدد يحققها'))
    if d == 0 and bad:
        ans += ' ، ' + '، '.join(f'{F(var)} ≠ {num_answer(r)}' for r in bad)
    return {'answer': ans, 'steps': steps, 'roots': []}


def real_solutions(lhs, rhs, var):
    """Every real solution, in order. SymPy writes the three real roots of a cubic with i in them: they are told by their value."""
    sols = [s for s in solve(Eq(lhs, rhs), var) if abs(s.evalf(30).as_real_imag()[1]) < 1e-15]
    expr = expand(lhs - rhs)
    if expr.is_polynomial(var) and all(c.is_rational for c in Poly(expr, var).all_coeffs()):
        out = []
        for r in real_roots(Poly(expr, var)):
            v = next((s for s in sols if s.is_real and abs(s.evalf(30) - r.evalf(30)) < 1e-15), r)
            if v not in out:
                out.append(v)
        return out
    return sorted(sols, key=lambda s: float(s.evalf(30).as_real_imag()[0]))


def solve_eq(text, var=x):
    left, right = text.split('=', 1)
    lhs, rhs = P(left), P(right)
    shown = f'{D(left)} = {D(right)}'
    steps = [step(shown, 'المسألة')]
    if not (lhs - rhs).free_symbols and LETTER.search(text):
        var = LOCALS[LETTER.search(text).group()]
    if not (lhs - rhs).free_symbols and not LETTER.search(text):
        ok = simplify(lhs - rhs) == 0
        return {'answer': 'صحيحة' if ok else 'غير صحيحة', 'steps': steps + [step('صحيحة' if ok else 'غير صحيحة', 'ما فيها مجهول')]}
    if (lhs - rhs).free_symbols and var not in (lhs - rhs).free_symbols:
        var = sorted((lhs - rhs).free_symbols, key=lambda s: s.name)[0]
    # letters besides the unknown (k x + 3 = 7), or trigonometry: solved directly, no sign tests on letters
    others = (lhs - rhs).free_symbols - {var}
    if any(a.has(var) for a in (lhs - rhs).atoms(sin, cos, tan)):
        sols = solveset(Eq(lhs, rhs), var, Interval(0, 360, False, True)) if MODE['deg'] else solveset(Eq(lhs, rhs), var)
        if not (sols == S.EmptySet or isinstance(sols, FiniteSet)):
            raise ValueError('ما قدرت أحصر الزوايا اللي تحققها')  # every angle, or not found: never «no solution»
        vals = sorted(sols, key=lambda v: float(v))
        unit = '°' if MODE['deg'] else ''
        def angle(v):
            # 30°, 150° when exact; otherwise a rounded angle (no «asin(3/10)·180/π» on the board)
            v = nsimplify(v) if v.is_number else v
            return f'{F(v)}{unit}' if v.is_rational or not MODE['deg'] else f'{round(float(v), 1)}{unit}'
        ans = ' أو '.join(f'{F(var)} = {angle(v)}' for v in vals) or 'ما لها حل بين ٠° و ٣٦٠°'
        steps.append(step(ans, 'الحل (الزوايا من ٠° إلى ٣٦٠°)' if MODE['deg'] else 'الحل'))
        return {'answer': ans, 'steps': steps, 'roots': [str(v) for v in vals]}
    if others:
        vals = solve(Eq(lhs, rhs), var)
        ans = ' أو '.join(f'{F(var)} = {F(simplify(v))}' for v in vals) or 'ما لها حل'
        steps.append(step(ans, f'نعزل {F(var)} (الحروف الثانية نعاملها مثل الأعداد)'))
        return {'answer': ans, 'steps': steps, 'roots': [str(v) for v in vals]}
    bad = forbidden(left, var) + [r for r in forbidden(right, var) if r not in forbidden(left, var)]
    settled = never_or_always(lhs, rhs, shown, steps, var, bad)
    if settled:
        return settled
    # parentheses → expanded
    el, er = expand(lhs), expand(rhs)
    if f'{F(el)} = {F(er)}' != shown:
        steps.append(step(f'{F(el)} = {F(er)}', 'نفك الأقواس ونرتّب' if '(' in shown else 'نرتّب'))
    el2, er2, L = clear_denominators(el, er, var)
    if L is not None:
        steps.append(step(f'{F(el2)} = {F(er2)}', f'نضرب الطرفين في {N(L)} عشان نتخلص من الكسور'))
        el, er = el2, er2
    expr = expand(el - er)
    den = denom(together(expr))
    if den.has(var):
        # a rational equation: the variable is in a denominator
        sols = [s for s in real_solutions(lhs, rhs, var) if s not in bad]
        if bad:
            steps.append(step('، '.join(f'{F(var)} ≠ {num_answer(r)}' for r in bad), 'شرط: المقام ما يساوي صفر'))
        common = lcm([denom(together(t)) for t in Add.make_args(lhs) + Add.make_args(rhs)])  # the least one: it brings in no roots of its own
        steps.append(step(f'{F(expand(cancel(expr * common)))} = 0', 'نضرب في المقام المشترك'))
        ans = ' أو '.join(equals(var, s) for s in sols) or 'ما لها حل'
        steps.append(step(ans, 'الحل (بعد ما نستبعد اللي يصفّر المقام)'))
        return {'answer': ans, 'steps': steps, 'roots': [str(s) for s in sols]}
    try:
        deg = Poly(expr, var).degree()
    except Exception:
        deg = None
    if bad:
        steps.append(step('، '.join(f'{F(var)} ≠ {num_answer(r)}' for r in bad), 'شرط: المقام ما يساوي صفر'))
    if deg == 1:
        same = sum(c * var ** k for (k,), c in Poly(el, var).terms() if k > 1)
        if same != 0:
            el, er = expand(el - same), expand(er - same)
            steps.append(step(f'{F(el)} = {F(er)}', f'نحذف {F(same)} من الطرفين لأنه نفسه فيهم'))
        more, ans, vals = linear_steps(el, er, var)
        steps += more
    elif deg == 2:
        more, ans, vals = quadratic_steps(expr, var)
        steps += [m for m in more if m['expr'] != steps[-1]['expr']]
    else:
        vals = real_solutions(lhs, rhs, var)
        ans = ' أو '.join(equals(var, s) for s in vals) or 'ما لها حل حقيقي'
        steps.append(step(ans, 'الحل'))
    if any(v in bad for v in vals):
        vals = [v for v in vals if v not in bad]
        ans = ' أو '.join(equals(var, s) for s in vals) or 'ما لها حل'
        steps.append(step(ans, 'نستبعد اللي يصفّر المقام'))
    out = {'answer': ans, 'steps': steps, 'roots': [str(v) for v in vals]}
    if vals:
        checks = []
        for v in [v for v in vals if not num_answer(v).startswith('≈')][:3]:
            l, r = lhs.subs(var, v), rhs.subs(var, v)
            checks.append(f'{F(var)} = {num_answer(v)} ← الطرف الأول {num_answer(simplify(l))}، والثاني {num_answer(simplify(r))}')
        if checks:
            out['check'] = 'نتحقق: نعوّض ' + ' ؛ '.join(checks)
    return out


def quadratic_steps(expr, var):
    steps = []
    p = Poly(expr, var)
    a, b, c = (S(v) for v in p.all_coeffs())
    g = gcd(gcd(a, b), c) if all(v.is_integer for v in (a, b, c)) else 1
    if a < 0:
        g = -abs(g) if g != 0 else -1
    std = expand(expr)
    steps.append(step(f'{F(std)} = 0', 'نخلي الطرف الثاني صفر (الصورة العامة)'))  # dropped by the caller when it repeats the problem
    if g not in (1, 0) and g != 1:
        std = expand(std / g)
        steps.append(step(f'{F(std)} = 0', f'نقسم الطرفين على {N(g)}'))
        p = Poly(std, var)
        a, b, c = (S(v) for v in p.all_coeffs())
    fac = factor(std)
    if fac != std and isinstance(fac, Mul) or (isinstance(fac, Pow) and fac.base.has(var)):
        parts = [f for f in Mul.make_args(fac) if f.has(var)]
        if c == 0:
            why = f'نطلع العامل المشترك {F(var)}'
        elif b == 0 and a == 1 and c < 0:
            why = 'فرق بين مربعين'
        elif a == 1:
            why = f'نبحث عن عددين حاصل ضربهما {N(c)} ومجموعهما {N(b)}'
        else:
            why = 'نحلّل الثلاثي'
        steps.append(step(f'{F(fac)} = 0', why))
        bases = []
        for f in parts:
            bf = f.base if isinstance(f, Pow) else f
            if bf not in bases:
                bases.append(bf)
        steps.append(step(' أو '.join(f'{F(bf)} = 0' for bf in bases), 'إذا حاصل الضرب صفر فأحد العوامل صفر'))
        vals = []
        for bf in bases:
            vals += solve(bf, var)
        vals = sorted(set(vals), key=lambda v: float(v))
    else:
        Dl = b ** 2 - 4 * a * c
        steps.append(step(f'المميز = ب² − ٤أج = {paren(b)}² − ٤×{paren(a)}×{paren(c)} = {N(Dl)}', 'ما تتحلّل بسهولة، فنستخدم القانون العام'))
        D = Dl
        if D < 0:
            steps.append(step('ما لها حلول حقيقية', 'المميز سالب'))
            return steps, 'ما لها حلول حقيقية', []
        vals = sorted(set([(-b + sqrt(D)) / (2 * a), (-b - sqrt(D)) / (2 * a)]), key=lambda v: float(v))
        top = f'± √({N(D)})' if b == 0 else f'{F(-b)} ± √({N(D)})'  # √(…) always: the page draws the root over exactly this
        steps.append(step(f'{F(var)} = ({top}) / {N(2 * a)}', 'القانون العام: س = (−ب ± √المميز) / ٢أ'))
    ans = ' أو '.join(f'{F(var)} = {num_answer(v)}' for v in vals) if vals else 'ما لها حل'
    if len(vals) == 1:
        ans = f'{F(var)} = {num_answer(vals[0])} (جذر مكرر)'
    steps.append(step(ans, 'الحل'))
    return steps, ans, vals


# ------------------------------------------------------------------ inequalities

OPS = ['<=', '>=', '<', '>']
FLIP = {'<': '>', '>': '<', '<=': '>=', '>=': '<='}
SHOW = {'<': '<', '>': '>', '<=': '≤', '>=': '≥'}


REL = {'<': lambda l, r: l < r, '>': lambda l, r: l > r, '<=': lambda l, r: l <= r, '>=': lambda l, r: l >= r}


def one_letter(*sides):
    """The unknown of an inequality, whatever its letter, and the sides with it as a real number."""
    letters = set().union(*(s.free_symbols for s in sides))
    if len(letters) != 1:
        raise ValueError('أحتاج متباينة فيها مجهول واحد')
    v = letters.pop()
    real = v if v.is_real else Symbol(v.name, real=True)
    return v, real, [s.subs(v, real) for s in sides]


def holds(lhs, rhs, var, op, at):
    """Is the inequality true at this number? (not where a side has no real value)"""
    sides = [complex(side.subs(var, at).evalf(30)) for side in (lhs, rhs)]
    if any(v != v or abs(v) == float('inf') or abs(v.imag) > 1e-12 for v in sides):
        return False
    d = sides[0].real - sides[1].real
    if abs(d) < 1e-12 * max(1, abs(sides[0])):
        d = 0
    return bool(REL[op](d, 0))


def ineq_set(lhs, rhs, var, op, bad):
    """The numbers that solve it, never one that makes a denominator zero; tried on numbers before it is told."""
    if (lhs - rhs).has(sin, cos, tan):
        raise ValueError('متباينة الزوايا تتكرر حلولها، وهذي تبي شرح')
    rel = REL[op](lhs, rhs)
    sol = S.Reals if rel in (True, S.true) else S.EmptySet if rel in (False, S.false) else solve_univariate_inequality(rel, var, relational=False)
    if bad:
        sol = sol - FiniteSet(*bad)
    parts = sol.args if isinstance(sol, Union) else [sol]
    if not all(p in (S.EmptySet, S.Reals) or isinstance(p, (Interval, FiniteSet)) for p in parts):
        raise ValueError('ما قدرت أكتب حلها')
    ends = [e for p in parts for e in ((p.start, p.end) if isinstance(p, Interval) else p if isinstance(p, FiniteSet) else ()) if abs(e) != oo] + bad
    beside = [Rational(str(round(float(e), 6))) + d for e in ends + [S.Zero] for d in (Rational(-1, 1000), Rational(1, 1000))]
    tries = [Rational(n, 7) for n in range(-150, 151, 4)] + beside + ends
    if any((t not in bad and holds(lhs, rhs, var, op, t)) != (sol.contains(t) == S.true) for t in tries):
        raise ValueError('ما قدرت أتأكد من الحل')
    return sol


def compound_ineq(text):
    """«-2 < 2x+1 < 5»: two inequalities at once, solved together."""
    parts = re.split(r'(<=|>=|<|>)', text)
    a, op1, mid, op2, b = [p.strip() for p in parts]
    v, var, (A, M, B) = one_letter(P(a), P(mid), P(b))
    bad = [r for part in (a, mid, b) for r in forbidden(part, v)]
    s1, s2 = ineq_set(A, M, var, op1, bad), ineq_set(M, B, var, op2, bad)
    sol = s1.intersect(s2)
    steps = [step(f'{D(a)} {SHOW[op1]} {D(mid)} {SHOW[op2]} {D(b)}', 'متباينة مركّبة'),
             step(f'{D(a)} {SHOW[op1]} {D(mid)}  و  {D(mid)} {SHOW[op2]} {D(b)}', 'نفصلها لمتباينتين'),
             step(f'{set_text(s1, var)}  و  {set_text(s2, var)}', 'نحل كل وحدة'),
             step(set_text(sol, var), 'الحل: الأعداد اللي تحقق الثنتين')]
    return {'answer': set_text(sol, var), 'steps': steps}


def solve_ineq(text):
    if len(re.findall(r'<=|>=|<|>', text)) == 2:
        return compound_ineq(text)
    op = next(o for o in OPS if o in text)
    left, right = text.split(op, 1)
    if not LETTER.search(text):
        ok = holds(P(left), P(right), x, op, S.Zero)
        return {'answer': 'صحيحة' if ok else 'غير صحيحة', 'steps': [step(f'{D(left)} {SHOW[op]} {D(right)}', 'المتباينة'), step('صحيحة' if ok else 'غير صحيحة', 'ما فيها مجهول')]}
    v0, var, (lhs, rhs) = one_letter(P(left), P(right))
    bad = forbidden(left, v0)
    bad += [r for r in forbidden(right, v0) if r not in bad]
    steps = [step(f'{D(left)} {SHOW[op]} {D(right)}', 'المتباينة')]
    expr = expand(lhs - rhs)
    try:
        deg = Poly(expr, var).degree()
    except Exception:
        deg = None
    if deg == 1 and not bad:
        el, er, L = clear_denominators(expand(lhs), expand(rhs), var)
        if L is not None:  # (a common denominator is positive: the sign of the inequality stays)
            steps.append(step(f'{F(el)} {SHOW[op]} {F(er)}', f'نضرب الطرفين في {N(L)} عشان نتخلص من الكسور (موجب، الإشارة ما تتغير)'))
        a1, b1 = (Poly(el, var).all_coeffs() if Poly(el, var).degree() == 1 else (0, el))
        a2, b2 = (Poly(er, var).all_coeffs() if Poly(er, var).degree() == 1 else (0, er))
        a1, b1, a2, b2 = map(S, (a1, b1, a2, b2))
        A, B = a1 - a2, b2 - b1
        if a2 != 0 or b1 != 0:
            steps.append(step(f'{F(A * var)} {SHOW[op]} {F(B)}', 'نجمع الحدود اللي فيها المجهول في طرف والأعداد في الطرف الثاني (مثل المعادلة)'))
        o = op
        if A < 0:
            o = FLIP[op]
            steps.append(step(f'{F(var)} {SHOW[o]} {over(B, A)}', f'نقسم على {N(A)} وهو سالب، فنقلب إشارة المتباينة'))
        elif A != 1:
            steps.append(step(f'{F(var)} {SHOW[o]} {over(B, A)}', f'نقسم الطرفين على {N(A)} (موجب، الإشارة ما تتغير)'))
        v = B / A
        ans = f'{F(var)} {SHOW[o]} {num_answer(v)}'
        steps.append(step(ans, 'الحل'))
        line = {'at': float(v), 'label': F(nsimplify(v)), 'dir': 'left' if o in ('<', '<=') else 'right', 'closed': o in ('<=', '>=')}
        return {'answer': ans, 'steps': steps, 'line': line, 'interval': interval_text(o, v)}
    sol = ineq_set(lhs, rhs, var, op, bad)
    roots = [r for r in real_solutions(lhs, rhs, var) if r not in bad] if expr.has(var) else []
    if roots or bad:
        why = 'نلقى أصفار الطرفين (نحلها كمعادلة)' if not bad else 'نلقى أصفار الطرفين، واللي يصفّر المقام ممنوع' if roots else 'اللي يصفّر المقام ممنوع'
        steps.append(step(' ، '.join([equals(var, r) for r in roots] + [f'{F(var)} ≠ {num_answer(r)}' for r in bad]), why))
        steps.append(step('نختبر إشارة كل فترة بين هذي الأعداد' if bad else 'نختبر إشارة كل فترة بين الأصفار', 'جدول الإشارات'))
    ans = set_text(sol, var)
    steps.append(step(ans, 'الحل'))
    return {'answer': ans, 'steps': steps}


def interval_text(op, v):
    s = num_answer(v)
    return {'<': f']−∞ ، {s}[', '<=': f']−∞ ، {s}]', '>': f']{s} ، ∞[', '>=': f'[{s} ، ∞['}[op]


def set_text(sol, var):
    if sol == S.EmptySet:
        return 'ما لها حل'
    if sol == S.Reals:
        return 'كل الأعداد الحقيقية'
    parts = sol.args if isinstance(sol, Union) else [sol]
    out = []
    for iv in parts:
        if isinstance(iv, Interval):
            lo = '−∞' if iv.start == -oo else num_answer(iv.start)
            hi = '∞' if iv.end == oo else num_answer(iv.end)
            out.append(f'{"]" if iv.left_open else "["}{lo} ، {hi}{"[" if iv.right_open else "]"}')
        else:
            out.append(F(iv))
    return ' ∪ '.join(out)


# ------------------------------------------------------------------ factor, simplify, systems, check

def factor_expr(text):
    e = expand(P(text))
    steps = [step(F(e), 'العبارة')]
    common = factor_terms(e)
    if common != e and isinstance(common, Mul):
        steps.append(step(F(common), 'نطلع العامل المشترك'))
    f = factor(e)
    if f != common:
        syms = sorted(e.free_symbols, key=lambda s: s.name)
        why = 'نحلّل'
        if len(syms) == 1:
            p = Poly(e, syms[0])
            co = p.all_coeffs()
            if p.degree() == 2 and len(co) == 3 and co[1] == 0 and co[0] > 0 and co[2] < 0:
                why = 'فرق بين مربعين: أ² − ب² = (أ − ب)(أ + ب)'
            elif p.degree() == 2 and co[0] == 1:
                why = f'نبحث عن عددين حاصل ضربهما {N(co[2])} ومجموعهما {N(co[1])}'
        steps.append(step(F(f), why))
    if f == e:
        steps.append(step(F(e), 'ما تتحلّل أكثر'))
    return {'answer': F(f), 'steps': steps}


def conditions(text):
    """What the letters may not be: every denominator of the problem as it was written, also one that cancels at once (x²/x: x ≠ 0)."""
    out = []
    for q in preorder_traversal(P(text, evaluate=False)):
        if not (isinstance(q, Pow) and q.exp.is_number and q.exp.doit().is_negative and q.base.free_symbols):
            continue
        under = q.base.doit()
        if under == 0:
            raise ValueError('المقام صفر')
        for f in Mul.make_args(factor(numer(together(under)))):
            f = f.base if isinstance(f, Pow) and f.exp.is_number and f.exp.is_positive else f
            if not f.free_symbols:
                continue
            v = min(f.free_symbols, key=lambda c: c.name)
            if f.has(sin, cos, tan) or not f.is_polynomial(v):
                out.append((v.name, 0, f'{F(f)} ≠ 0'))
                continue
            for r in solve(f, v):
                if r.free_symbols or abs(r.evalf(30).as_real_imag()[1]) < 1e-15:
                    out.append((v.name, 0 if r.free_symbols else float(r.evalf(30).as_real_imag()[0]), f'{F(v)} ≠ {num_answer(r)}'))
    return '، '.join(dict.fromkeys(t for _, _, t in sorted(out)))


def quotient(n, d):
    """«n / d» on one line for the page to stack: what is not one number or letter in its brackets, so all of it goes over the bar."""
    return F(n) if d == 1 else ' / '.join(F(v) if v.is_Integer and v >= 0 or v.is_Symbol else f'({F(v)})' for v in (n, d))


def simplify_expr(text):
    e = P(text)
    steps = [step(D(text), 'العبارة')]
    cond = conditions(text)
    # the fraction as it was written (SymPy has already cancelled it in e)
    u = P(text, evaluate=False)
    num, den = (S(nsimplify(v.doit(), rational=True) if v.has(Float) else v.doit()) for v in fraction(u)) if isinstance(u, Mul) else (e, S.One)
    written = bool(den.free_symbols) and simplify(num / den - e) == 0
    if not written:
        num, den = fraction(together(e))
    if not den.free_symbols:
        ans = F(simplify(e)) if den == 1 else F(cancel(e))
        steps.append(step(ans, 'نبسّط'))
    else:
        fn, fd = factor(num), factor(den)
        if not written or (F(fn), F(fd)) != (F(num), F(den)):
            steps.append(step(quotient(fn, fd), 'نحلّل البسط والمقام' if written else 'نجمعها في كسر واحد'))
        cn, cd = fraction(cancel(e))
        ans = F(cancel(e))
        steps.append(step(quotient(factor(cn), factor(cd)), 'نختصر العامل المشترك' if simplify(den / cd).free_symbols or simplify(den / cd) != 1 else 'ما فيه عامل مشترك نختصره'))
    if cond:
        steps.append(step(cond, 'بشرط: المقام الأصلي ما يساوي صفر'))
    return {'answer': ans + (f' ، {cond}' if cond else ''), 'steps': steps}


def solve_system(text):
    eqs = [p for p in re.split(r'[,،;]', text) if '=' in p]
    if len(eqs) != 2:
        raise ValueError('أحتاج معادلتين')
    E1 = [P(s) for s in eqs[0].split('=', 1)]
    E2 = [P(s) for s in eqs[1].split('=', 1)]
    e1, e2 = Eq(*E1), Eq(*E2)
    syms = sorted((e1.free_symbols | e2.free_symbols), key=lambda s: s.name)
    if len(syms) != 2:
        raise ValueError('أحتاج مجهولين')
    a, b = syms
    steps = [step(f'{F(E1[0])} = {F(E1[1])}  ،  {F(E2[0])} = {F(E2[1])}', 'النظام')]
    # the letter that one of the equations gives plainly (with a number in front of it): never one branch of ±√
    d1, d2 = expand(E1[0] - E1[1]), expand(E2[0] - E2[1])
    plain = [(d, o, v) for d, o in ((d1, E2), (d2, E1)) for v in (b, a) if d.is_polynomial(v) and d.has(v) and diff(d, v).is_number]
    linear = all(d.is_polynomial(a, b) and Poly(d, a, b).total_degree() == 1 for d in (d1, d2))
    if plain:
        d, other, v = plain[0]
        w = a if v == b else b
        val = solve(d, v)[0]
        of = f'نكتب {F(v)} بدلالة {F(w)}' if val.has(w) else f'نعرف {F(v)}'
        steps.append(step(f'{F(v)} = {F(val)}', f'من المعادلة {"الأولى" if d is d1 else "الثانية"} {of}'))
        l, r = expand(other[0].subs(v, val)), expand(other[1].subs(v, val))
        if not (l - r).free_symbols:
            # the unknown cancelled out: the same line twice, or two parallel lines
            if simplify(l - r) == 0:
                if not linear:
                    raise ValueError('حلولها خط كامل، مو نقاط')
                steps.append(step('المعادلتان نفس المستقيم', 'لما نعوّض يختفي المجهول ويطلع كلام صحيح دايماً'))
                return {'answer': 'عدد لا نهائي من الحلول', 'steps': steps}
            steps.append(step('ما له حل', 'لما نعوّض يختفي المجهول ويطلع كلام خطأ' + (': المستقيمان متوازيان' if linear else '')))
            return {'answer': 'ما له حل', 'steps': steps}
        steps.append(step(f'{F(l)} = {F(r)}', f'نعوّض في المعادلة {"الثانية" if d is d1 else "الأولى"}'))
    sols = [s for s in solve([e1, e2], [a, b], dict=True)]
    if any(set(s) != {a, b} or any(v.free_symbols for v in s.values()) for s in sols):
        raise ValueError('حلولها مو نقاط محددة')
    sols = [s for s in sols if all(abs(v.evalf(30).as_real_imag()[1]) < 1e-15 for v in s.values())]
    if not sols:
        steps.append(step('ما له حل', 'ما فيه أعداد حقيقية تحقق المعادلتين مع بعض'))
        return {'answer': 'ما له حل', 'steps': steps}
    if any(simplify(d.subs(s)) != 0 for s in sols for d in (d1, d2)):
        raise ValueError('ما قدرت أتأكد من الحل')
    sols.sort(key=lambda s: (float(s[a]), float(s[b])))
    ans = ' أو '.join('، '.join(equals(k, s[k]) for k in (a, b)) for s in sols)
    if len(sols) == 1:
        first, second = (b, a) if plain and v == a else (a, b)  # the one the last line gives comes first
        steps.append(step(equals(first, sols[0][first]), 'نحل المعادلة'))
        steps.append(step(equals(second, sols[0][second]), f'نعوّض قيمة {F(first)}'))
    else:
        if plain:
            steps.append(step(' أو '.join(dict.fromkeys(equals(w, s[w]) for s in sorted(sols, key=lambda s: float(s[w])))), 'نحل المعادلة'))
        steps.append(step(ans, f'نعوّض كل قيمة ونلقى {F(v)}' if plain else 'نحل المعادلتين مع بعض'))
    return {'answer': ans, 'steps': steps}


def check_answer(text):
    # «x=4 | 2x+3=11»
    given, eq = text.split('|', 1)
    var_s, val_s = given.split('=', 1)
    var, val = P(var_s), P(val_s)
    if val.is_Symbol and not var.is_Symbol:
        var, val = val, var  # «4 = x» says the same
    if not var.is_Symbol:
        raise ValueError('أحتاج الجواب بهالشكل: س = ٤')
    left, right = eq.split('=', 1)
    if val in forbidden(left, var) + forbidden(right, var):
        return {'answer': 'غلط', 'correct': False, 'steps': [step(f'{D(left)} = {D(right)}', 'المعادلة'), step(f'{F(var)} = {F(val)}', 'نعوّض'), step('الجواب غلط ✘', 'يصفّر المقام')]}
    l, r = P(left).subs(var, val), P(right).subs(var, val)
    ok = simplify(l - r) == 0
    steps = [step(f'{F(P(left))} = {F(P(right))}', 'المعادلة'),
             step(f'{F(var)} = {F(val)}', 'نعوّض'),
             step(f'{num_answer(simplify(l))} = {num_answer(simplify(r))}', 'نحسب الطرفين'),
             step('الجواب صحيح ✔' if ok else 'الجواب غلط ✘', '')]
    return {'answer': 'صحيح' if ok else 'غلط', 'steps': steps, 'correct': ok}


def decimal_text(v):
    """Decimals in, decimals out (4.6, not 23/5), with every digit; what never ends (1.5/7) is told as it is, with its «≈»."""
    return (exact_decimal(v) if v.is_Rational else None) or num_answer(v)


def evaluate(text):
    try:
        e = P(text)
    except NotReal:
        return {'answer': 'ما له قيمة حقيقية', 'steps': [step(D(text, checked=True), 'العبارة'), step('ما له قيمة حقيقية', 'جذر عدد سالب أو لوغاريتمه مو عدد حقيقي')]}
    v = simplify(e)
    ans = decimal_text(v) if '.' in text and v.is_number and v.is_real else num_answer(v)
    return {'answer': ans, 'steps': [step(D(text), 'العبارة'), step(f'{D(text)} {ans}' if ans.startswith('≈') else ans, 'الناتج')]}


def derivative(text):
    e = P(text)
    var = x if x in e.free_symbols else (sorted(e.free_symbols, key=lambda s: s.name) or [x])[0]
    d = diff(e, var)
    return {'answer': F(simplify(d)), 'steps': [step(F(e), 'الدالة'), step(F(d), 'نشتق كل حد'), step(F(simplify(d)), 'نبسّط')]}


def integral(text):
    e = P(text)
    var = x if x in e.free_symbols else (sorted(e.free_symbols, key=lambda s: s.name) or [x])[0]
    i = integrate(e, var)
    return {'answer': F(i) + ' + ث', 'steps': [step(F(e), 'الدالة'), step(F(i) + ' + ث', 'نكامل كل حد (ث ثابت التكامل)')]}


TASKS = {'solve': None, 'inequality': solve_ineq, 'factor': factor_expr, 'simplify': simplify_expr,
         'system': solve_system, 'check': check_answer, 'evaluate': evaluate, 'derivative': derivative, 'integral': integral}


def handle(req_json):
    try:
        req = json.loads(req_json)
        task, text = str(req.get('task', '')), str(req.get('expr', ''))[:300]
        MODE['deg'] = task not in ('derivative', 'integral') and req.get('angles') != 'rad'
        if task not in TASKS:
            raise ValueError('مهمة غير معروفة')
        if task == 'solve':
            if any(o in text for o in OPS):
                task, out = 'inequality', solve_ineq(text)
            elif text.count('=') >= 2 and re.search(r'[,،;]', text):
                task, out = 'system', solve_system(text)
            elif '=' in text:
                out = solve_eq(text)
            else:
                task, out = 'factor', factor_expr(text)
        else:
            out = TASKS[task](text)
        # the same line twice in a row says nothing new
        steps = out.get('steps') or []
        kept = []
        for st in steps:
            if kept and st['expr'] == kept[-1]['expr']:
                if len(kept) == 1:
                    kept.append(st)  # the problem itself is already the answer («5», «x² + 1»): both lines say something
                elif st.get('why'):
                    kept[-1] = {**kept[-1], 'why': st['why']}  # one line, with the later (more useful) reason
                continue
            kept.append(st)
        out['steps'] = kept
        return json.dumps({'ok': True, 'task': task, **out}, ensure_ascii=False)
    except Exception as err:  # every failure is a plain answer, never a crash
        msg = str(err) if isinstance(err, ValueError) and re.search('[؀-ۿ]', str(err)) else 'ما قدرت أحل هذي بالطريقة اللي انكتبت فيها'
        return json.dumps({'ok': False, 'error': msg, 'detail': type(err).__name__ + ': ' + str(err)[:200]}, ensure_ascii=False)
