// 5.13 «يعرف يستخدم الاستراتيجيات والحركات اللي صممناها»: what kind of question it is picks the way of
// explaining (core/explain-ways.js), the scene (live_explain / a ready template) and the living move
// (core/alive/moves) before any mind is asked. A wish he is sure of («ارسم لهم س أصغر من ٣ على خط
// الأعداد») starts at once with the teacher's own numbers; for the rest the pick goes to Claude in one
// line, so it does not have to think which of the hundreds fits. What worked and what did not with the
// class is remembered per kind of question (WayMemory) and wins over these rules. Pure.

import { normalize } from './arabic.js';
import { meaningOf, wishOf, ownIdeas, plainOmani } from './question-key.js';
import { spokenToMath, withDigits } from './spoken-math.js';
import { readLine } from './known-sums.js';
import { quadIn } from './more-sums.js';
import { WAYS, wayById, wayFromWords } from './explain-ways.js';

const live = (kind, data) => ({ name: 'live_explain', input: { kind, data } });
const ready = (template, params) => ({ name: 'stage', input: { template, ...(params ? { params } : {}) } });
const lesson = (text) => ({ name: 'maths_lesson', input: { op: 'open', text } });

/**
 * on: every one of these ideas (a|b = either); ask: only when he asks this way; way; step: what can be
 * shown at once; act: the living move for the step that matters; also: other ideas that may stand in the
 * sentence without changing it. Read from the top: the first that fits.
 */
export const RIGHT_WAYS = [
  // signs, inequalities
  { id: 'minus-bracket', on: ['bracket', 'flipsign|negative|sign|minus'], way: 'steps', act: 'op_serve_the_bracket', also: ['term', 'expand', 'negative', 'flipsign', 'sign', 'times', 'minus'] },
  { id: 'ineq-equation', on: ['inequality'], ask: ['diff'], way: 'compare', step: live('graph', { mode: 'ray', at: 3, op: '>' }), act: 'write_marker', also: ['solution', 'equation'] },
  { id: 'flip-sign', on: ['flipsign', 'negative|by:negative|over|times|inequality'], way: 'example', step: ready('inequality_flip_negative'), act: 'compare_sea_depth', also: ['inequality', 'over', 'times', 'negative', 'by:negative', 'bothsides'] },
  { id: 'open-closed', on: ['openclosed'], way: 'picture', step: live('graph', { mode: 'ray', at: 3, op: '<=' }), act: 'write_marker', also: ['inequality', 'numberline', 'circle', 'point', 'solution', 'symbol'] },
  { id: 'ineq-ray', on: ['inequality|numberline', 'numberline|openclosed'], way: 'picture', step: live('graph', { mode: 'ray', at: 3, op: '<=' }), act: 'write_marker', also: ['inequality', 'solution', 'symbol'], read: 'ray' },
  { id: 'ineq-solve', on: ['inequality'], way: 'steps', step: live('graph', { mode: 'ray', at: 3, op: '<' }), act: 'op_take_from_both', also: ['solution', 'bothsides'], read: 'ray' },
  // equations
  { id: 'move-sign', on: ['flipsign', 'move|otherside|oneside'], way: 'steps', step: live('balance', { equation: '2x+3=11' }), act: 'op_take_from_both', also: ['otherside', 'oneside', 'bothsides', 'equation', 'number', 'sign', 'flipsign', 'move', 'term'] },
  { id: 'both-sides', on: ['bothsides|oneside', 'bothsides|otherside|minus|over|plus|times'], way: 'picture', step: live('balance', { equation: '2x+3=11' }), act: 'op_take_from_both', also: ['otherside', 'oneside', 'bothsides', 'equation', 'number', 'minus', 'plus', 'over', 'times', 'equalsign'] },
  { id: 'move-term', on: ['equation|bothsides|otherside|oneside', 'flipsign|move|bothsides|minus|over|plus'], way: 'hands', step: live('balance', { equation: '2x+3=11' }), act: 'op_take_from_both', also: ['otherside', 'oneside', 'bothsides', 'equation', 'number', 'sign', 'flipsign', 'move', 'plus', 'minus', 'over', 'equalsign'], read: 'equation' },
  { id: 'check-answer', on: ['solution'], ask: ['tell'], rest: ['صح'], way: 'reverse', act: 'seal_jump_stamp', also: ['equation', 'substitution', 'variable', 'xs'] },
  { id: 'system-substitution', on: ['system|substitution', 'substitution'], way: 'steps', step: live('graph', { mode: 'two', m: 1, c: 1, m2: -1, c2: 5 }), act: 'op_serve_the_bracket', also: ['system', 'equation', 'elimination'] },
  { id: 'system-elimination', on: ['elimination'], way: 'steps', step: live('graph', { mode: 'two', m: 1, c: 1, m2: -1, c2: 5 }), act: 'op_take_from_both', also: ['system', 'equation', 'variable', 'substitution'] },
  { id: 'system-graph', on: ['system|intersection', 'graph|intersection|line|point|solution|nosolution|infinite'], way: 'picture', step: live('graph', { mode: 'two', m: 1, c: 1, m2: -1, c2: 5 }), act: 'write_marker', also: ['system', 'line', 'point', 'solution', 'nosolution', 'infinite', 'graph', 'equation', 'parallel'] },
  { id: 'system', on: ['system'], way: 'steps', step: live('graph', { mode: 'two', m: 1, c: 1, m2: -1, c2: 5 }), act: 'op_take_from_both', also: ['solution', 'variable'] },
  { id: 'quad-formula', on: ['quadformula|discriminant'], way: 'steps', step: live('graph', { mode: 'quad', a: 1, b: -5, c: 6 }), act: 'write_marker', also: ['quadratic', 'solution', 'root', 'nosolution', 'negative', 'equation'] },
  { id: 'factor-or-formula', on: ['factorise', 'quadformula'], way: 'compare', act: 'write_marker', also: ['quadratic', 'solution', 'equation'] },
  { id: 'zero-product', on: ['bracket|times', 'zero'], way: 'question', act: 'ask_freeze_mid_lift', also: ['times', 'bracket', 'equalsign', 'factorise', 'quadratic'] },
  { id: 'square-diff', on: ['squarediff'], way: 'steps', act: 'part_the_rows', also: ['factorise', 'squaresum'] },
  { id: 'factor-expand', on: ['factorise', 'expand'], way: 'compare', step: live('tiles', { mode: 'expand', a: 2, p: 3 }), act: 'part_the_rows', also: ['bracket', 'quadratic'] },
  { id: 'factor', on: ['factorise|commonfactor'], way: 'steps', step: live('tiles', { mode: 'factor', p: 2, q: 3 }), act: 'part_the_rows', also: ['quadratic', 'expression', 'area', 'rectangle', 'commonfactor', 'squarediff', 'number'] },
  { id: 'square-bracket', on: ['wholesquare'], way: 'example', step: live('tiles', { mode: 'expand', a: 2, p: 3 }), act: 'slip_second_guest', also: ['expand', 'plus', 'term', 'squaresum', 'squared', 'bracket', 'equalsign', 'minus'] },
  { id: 'expand', on: ['expand|bracket'], way: 'picture', step: live('tiles', { mode: 'expand', a: 2, p: 3 }), act: 'op_serve_the_bracket', also: ['bracket', 'times', 'expand', 'minus', 'negative', 'flipsign', 'term'] },
  { id: 'parabola-opens', on: ['opens'], way: 'compare', step: live('graph', { mode: 'quad', a: 1, b: -4, c: 3 }), act: 'top_coffee_on_curve', also: ['parabola', 'quadratic', 'graph', 'function', 'coefficient', 'equation', 'vertex'] },
  { id: 'equation-roots', on: ['equation|quadratic', 'root|xintercept'], no: ['cuberoot', 'squared', 'surd'], way: 'picture', step: live('graph', { mode: 'quad', a: 1, b: -5, c: 6 }), act: 'write_marker', also: ['graph', 'quadratic', 'solution', 'equation'] },
  { id: 'parabola-root', on: ['parabola|quadratic|graph', 'xintercept|xaxis|solution|root'], way: 'picture', step: live('graph', { mode: 'quad', a: 1, b: -5, c: 6 }), act: 'write_marker', also: ['parabola', 'quadratic', 'graph', 'equation', 'intersection', 'solution', 'root', 'xaxis', 'xintercept', 'function'] },
  { id: 'parabola', on: ['parabola|vertex|symmetryaxis'], way: 'picture', step: live('graph', { mode: 'quad', a: 1, b: -4, c: 3 }), act: 'top_coffee_on_curve', also: ['quadratic', 'graph', 'function', 'vertex', 'symmetryaxis', 'coefficient'] },
  { id: 'quadratic', on: ['quadratic'], way: 'steps', step: live('graph', { mode: 'quad', a: 1, b: -5, c: 6 }), act: 'write_marker', also: ['solution', 'equation', 'function'] },
  { id: 'like-terms', on: ['simplify|term', 'term|expression|plus|variable'], way: 'hands', step: ready('like_terms_merge'), act: 'arrive_hang_terms', also: ['term', 'expression', 'plus', 'variable', 'similar', 'solution'] },
  { id: 'equation-expression', on: ['equation', 'expression'], way: 'compare', step: live('balance', { equation: '2x+3=11' }), act: 'write_marker', also: [] },
  { id: 'variable', on: ['variable|xs', 'variable|xs'], ask: ['what', 'why', 'diff'], way: 'hands', step: live('balance', { equation: 'x+3=8' }), act: 'ask_stand_in_the_gap', also: ['constant', 'symbol', 'number', 'coefficient'] },
  { id: 'equation', on: ['equation'], way: 'hands', step: live('balance', { equation: '2x+3=11' }), act: 'op_take_from_both', also: ['solution', 'balance', 'bothsides'], read: 'equation' },
  // powers, numbers
  { id: 'zero-power', on: ['powzero'], way: 'table', step: live('pattern', { mode: 'geo', a: 1, r: 2, n: 5 }), act: 'arrive_roll_the_zeros', also: ['number', 'power'] },
  { id: 'fraction-power', on: ['fractionpower|power', 'root|fractionpower|fraction'], way: 'reverse', act: 'write_marker', also: ['power', 'fraction', 'root', 'number'] },
  { id: 'negative-power', on: ['negativepower'], way: 'table', step: live('pattern', { mode: 'geo', a: 1, r: 2, n: 5 }), act: 'write_marker', also: ['power', 'fraction', 'root'] },
  { id: 'square-number', on: ['squared', 'number'], way: 'picture', step: live('pattern', { mode: 'square', c: 0, n: 5 }), act: 'write_marker', also: ['number', 'cube'], no: ['power', 'root', 'plus', 'area', 'circle', 'halfdiameter', 'triangle', 'rightangle', 'side', 'unit'] },
  { id: 'power', on: ['power|powpower|squared|cubed'], way: 'steps', act: 'write_marker', also: ['times', 'base', 'number', 'plus', 'over', 'cube', 'squared'], no: ['area', 'circle', 'halfdiameter', 'triangle', 'rightangle', 'side', 'unit'] },
  { id: 'divide-by-zero', on: ['by:zero'], way: 'story', act: 'split_deal_dates', also: ['over', 'number', 'undefined'] },
  { id: 'neg-times-neg', on: ['negtimesneg|negative', 'negtimesneg|positive|times'], way: 'table', step: live('pattern', { mode: 'arith', a: -6, d: 3, n: 5 }), act: 'turn_then_backstep', also: ['times', 'positive', 'negative', 'sign'] },
  { id: 'negative-add', on: ['negative', 'plus|minus'], way: 'act', step: live('numberline', { start: -3, steps: [5] }), act: 'walk_forward_back_add', also: ['number', 'numberline'] },
  { id: 'fraction-add', on: ['fraction|numerator|denominator', 'plus|denominator'], way: 'example', step: live('fraction', { n: 1, d: 4, add: 2 }), act: 'slip_add_the_bottoms', also: ['numerator', 'denominator', 'plus'] },
  { id: 'fraction', on: ['fraction'], way: 'hands', step: live('fraction', { n: 3, d: 4 }), act: 'walk_quarters_past_one', also: ['number', 'numerator', 'denominator', 'over'] },
  { id: 'compound', on: ['interest'], way: 'table', act: 'write_marker', also: ['compound', 'percent'] },
  { id: 'first-price', on: ['firstprice'], way: 'reverse', act: 'write_marker', also: ['price', 'percent'] },
  { id: 'percent-price', on: ['price', 'percent'], way: 'picture', step: live('percent', { p: 25, of: 80 }), act: 'write_marker', also: [], read: 'percent' },
  { id: 'price', on: ['price'], way: 'steps', act: 'write_marker', also: ['percent', 'number'] },
  { id: 'percent', on: ['percent'], way: 'picture', step: live('percent', { p: 25, of: 80 }), act: 'write_marker', also: ['number', 'fraction', 'ratio'] },
  { id: 'ratio', on: ['ratio|proportion'], way: 'hands', step: live('ratio', { a: 2, b: 3, k: 2 }), act: 'two_hands_ratio', also: ['proportion', 'fraction'] },
  { id: 'prime', on: ['prime|gcf|lcm'], way: 'picture', step: live('factors', { n: 60 }), act: 'split_wedge_primes', also: ['number', 'factorise', 'gcf', 'lcm'] },
  { id: 'root-denominator', on: ['root', 'denominator|rational'], way: 'steps', act: 'write_marker', also: ['fraction', 'number'] },
  { id: 'root-sum', on: ['root', 'plus|distribute|minus'], way: 'example', act: 'write_marker', also: ['times', 'plus', 'minus', 'distribute'] },
  { id: 'root', on: ['root|surd|cuberoot'], way: 'reverse', act: 'write_marker', step: live('area', { shape: 'rect', b: 5, h: 5 }), also: ['squared', 'number', 'negative', 'positive', 'irrational', 'square'] },
  { id: 'number-kinds', on: ['irrational|rational|real|integer'], way: 'compare', act: 'write_marker', also: ['number', 'root', 'pi', 'fraction', 'decimal', 'endless', 'integer', 'rational', 'irrational', 'real'] },
  { id: 'scientific', on: ['scientific'], way: 'table', act: 'arrive_roll_the_zeros', also: ['number'] },
  // lines
  { id: 'slope-zero', on: ['slope|horizontal|vertical', 'horizontal|vertical|undefined|zero'], way: 'picture', step: live('graph', { mode: 'line', m: 0, c: 2 }), act: 'one_across_then_climb', also: ['slope', 'horizontal', 'vertical', 'undefined', 'zero', 'line'] },
  { id: 'slope-parallel', on: ['parallel|perpendicular'], way: 'picture', act: 'arms_that_cannot_meet', also: ['slope', 'line', 'nosolution', 'intersection'] },
  { id: 'intercept', on: ['yintercept|xintercept'], way: 'picture', step: live('graph', { mode: 'line', m: 2, c: 1 }), act: 'one_across_then_climb', also: ['line', 'lineform', 'slope', 'graph', 'constant', 'yaxis', 'xaxis', 'symbol'], read: 'line' },
  { id: 'line-form', on: ['lineform'], way: 'picture', step: live('graph', { mode: 'line', m: 2, c: 1 }), act: 'one_across_then_climb', also: ['line', 'slope', 'yintercept', 'graph', 'point'], read: 'line' },
  { id: 'slope', on: ['slope|steep'], way: 'picture', step: live('graph', { mode: 'line', m: 2, c: 1 }), act: 'one_across_then_climb', also: ['line', 'point', 'steep', 'distance', 'height', 'graph', 'positive', 'negative', 'equation'], read: 'line' },
  { id: 'line-draw', on: ['line|graph|ys'], asks: 'show', way: 'picture', step: live('graph', { mode: 'line', m: 1, c: 2 }), act: 'write_marker', also: ['point', 'line', 'graph', 'xs', 'ys', 'equation'], read: 'line' },
  { id: 'function-graph', on: ['function|vline', 'graph|vline'], way: 'picture', act: 'write_marker', also: ['relation', 'vline', 'graph', 'function'] },
  { id: 'domain', on: ['domain|codomain', 'range|codomain|function|domain'], way: 'picture', act: 'write_marker', also: ['function', 'range', 'domain', 'codomain', 'graph', 'xs', 'ys'] },
  { id: 'function', on: ['function|vline|domain|codomain|relation'], way: 'story', act: 'write_marker', also: ['relation', 'vline', 'graph'] },
  { id: 'distance', on: ['distance|midpoint', 'point|pythagoras|midpoint'], way: 'picture', step: live('triangle', { mode: 'pyth', a: 3, b: 4 }), act: 'write_marker', also: ['point', 'pythagoras', 'plane'] },
  // triangles
  { id: 'trig', on: ['trig|sine|cosine|tangent'], way: 'picture', step: live('triangle', { mode: 'trig', a: 3, b: 4, fn: 'sin' }), act: 'write_marker', also: ['trig', 'sine', 'cosine', 'tangent', 'triangle', 'opposite', 'adjacent', 'hypotenuse', 'angle', 'rightangle'], read: 'trig' },
  { id: 'pyth-leg', on: ['pythagoras|hypotenuse|rightangle', 'side'], ask: ['find', 'how'], way: 'steps', step: live('triangle', { mode: 'leg', a: 3, c: 5 }), act: 'write_marker', also: ['triangle', 'pythagoras', 'hypotenuse', 'rightangle', 'minus', 'side'], no: ['longest'] },
  { id: 'pyth-converse', on: ['triangle|rightangle', 'rightangle'], ask: ['tell', 'whether'], way: 'reverse', step: live('triangle', { mode: 'pyth', a: 3, b: 4 }), act: 'write_marker', also: ['triangle', 'side', 'length', 'pythagoras', 'angle'] },
  { id: 'hypotenuse', on: ['hypotenuse'], ask: ['what', 'tell', 'why', 'which', 'whether', 'how'], way: 'picture', step: live('triangle', { mode: 'pyth', a: 3, b: 4 }), act: 'write_marker', also: ['side', 'longest', 'triangle', 'rightangle', 'pythagoras'] },
  { id: 'pythagoras', on: ['pythagoras|hypotenuse'], way: 'picture', step: live('triangle', { mode: 'pyth', a: 3, b: 4 }), act: 'write_marker', also: ['triangle', 'side', 'rightangle', 'squared', 'hypotenuse', 'length'] },
  { id: 'pyth-squares', on: ['rightangle|triangle', 'squared'], way: 'picture', step: live('triangle', { mode: 'pyth', a: 3, b: 4 }), act: 'write_marker', also: ['side', 'triangle', 'rightangle'] },
  { id: 'similar', on: ['similar|congruent|scale'], way: 'compare', step: live('transform', { points: [[1, 1], [3, 1], [1, 2]], t: { kind: 'dilate', k: 2 } }), act: 'write_marker', also: ['triangle', 'congruent', 'similar', 'side', 'angle', 'area'] },
  { id: 'tangent-line', on: ['tangentline'], way: 'picture', act: 'write_marker', also: ['circle', 'halfdiameter', 'angle', 'rightangle', 'point'] },
  { id: 'any-triangle', on: ['sinerule|cosinerule'], way: 'steps', act: 'write_marker', also: ['triangle', 'side', 'angle', 'sinerule', 'cosinerule'] },
  { id: 'polygon-angles', on: ['polygon', 'angle'], way: 'picture', act: 'top_angle_arms', also: ['side', 'triangle', 'degree', 'number'] },
  { id: 'triangle-sum', on: ['triangle', 'angle|degree'], way: 'hands', step: live('triangle', { mode: 'sum', A: 50, B: 60 }), act: 'top_angle_arms', also: ['angle', 'degree', 'plus', 'set'] },
  { id: 'triangle-area', on: ['triangle', 'area'], way: 'picture', step: live('area', { shape: 'triangle', b: 6, h: 4 }), act: 'write_marker', also: ['height', 'base', 'rectangle'] },
  { id: 'angle', on: ['angle|degree|radian'], way: 'act', step: live('angle', { deg: 60, mode: 'measure' }), act: 'top_angle_arms', also: ['line', 'rightangle', 'degree', 'parallel'] },
  // circles
  { id: 'arc', on: ['arc|sector'], way: 'picture', step: live('circle', { r: 5, mode: 'arc', deg: 90 }), act: 'write_marker', also: ['angle', 'circle', 'halfdiameter', 'area', 'length', 'circumference', 'sector', 'degree', 'ratio'] },
  { id: 'area-perimeter', on: ['area', 'circumference'], way: 'compare', step: live('circle', { r: 3, mode: 'circumference' }), act: 'roll_out_the_wheel', also: ['circle', 'unit', 'halfdiameter', 'diameter', 'rectangle', 'pi'] },
  { id: 'pi', on: ['pi'], way: 'picture', step: live('circle', { r: 3, mode: 'circumference' }), act: 'roll_out_the_wheel', also: ['circle', 'circumference', 'diameter', 'irrational', 'infinite', 'number', 'decimal', 'endless'], no: ['area'] },
  { id: 'circle-area', on: ['circle|halfdiameter|pi|diameter', 'area'], way: 'picture', step: live('circle', { r: 3, mode: 'area' }), act: 'roll_out_the_wheel', also: ['pi', 'halfdiameter', 'squared', 'diameter', 'rectangle', 'circle'], read: 'circle' },
  { id: 'circle-round', on: ['circumference'], way: 'picture', step: live('circle', { r: 3, mode: 'circumference' }), act: 'roll_out_the_wheel', also: ['circle', 'diameter', 'halfdiameter', 'pi', 'length'], read: 'circle' },
  { id: 'circle-parts', on: ['halfdiameter|diameter|chord'], way: 'picture', step: live('circle', { r: 3, mode: 'circumference' }), act: 'write_marker', also: ['circle', 'halfdiameter', 'diameter', 'chord', 'point'] },
  // solids, areas
  { id: 'solid', on: ['cylinder|cone|sphere|pyramid|prism'], way: 'picture', step: { name: 'solid_3d', input: { op: 'show', solid: 'cylinder' } }, act: 'lean_the_board_stack', also: ['volume', 'surface', 'lateral', 'height', 'halfdiameter', 'area', 'base', 'cylinder', 'cone'], read: 'solid' },
  { id: 'volume', on: ['volume|cuboid|prism|cylinder|cone|pyramid|sphere'], way: 'hands', step: live('volume', { l: 4, w: 3, h: 2 }), act: 'lean_the_board_stack', also: ['area', 'height', 'cube', 'cylinder', 'cone', 'prism', 'pyramid', 'surface', 'cuboid', 'base'] },
  { id: 'area', on: ['area|surface'], way: 'picture', step: live('area', { shape: 'rect', b: 6, h: 4 }), act: 'write_marker', also: ['rectangle', 'parallelogram', 'unit', 'length'] },
  { id: 'transform', on: ['reflection|rotation|translation|enlargement|symmetry'], way: 'act', step: live('transform', { points: [[1, 1], [3, 1], [1, 2]], t: { kind: 'reflect', line: 'y' } }), act: 'write_marker', also: ['point', 'triangle', 'axis', 'yaxis', 'xaxis'], read: 'transform' },
  // chance and data
  { id: 'coin-memory', on: ['probability|coin|dice', 'coin|dice|independent'], way: 'act', step: live('chance', { mode: 'coins', n: 2, heads: 2 }), act: 'write_marker', also: ['probability', 'coin', 'dice', 'event', 'independent', 'sum'], read: 'chance' },
  { id: 'chance-range', on: ['probability', 'zero|negative|number|percent|fraction|theoretical|experimental'], way: 'picture', step: live('chance', { mode: 'spinner', parts: [3, 1], target: 0 }), act: 'write_marker', also: ['number', 'zero', 'negative', 'theoretical', 'experimental', 'percent', 'fraction', 'integer'] },
  { id: 'chance', on: ['probability|samplespace|event|complement'], way: 'hands', step: live('chance', { mode: 'spinner', parts: [3, 1], target: 0 }), act: 'write_marker', also: ['event', 'samplespace', 'complement'] },
  { id: 'mean', on: ['mean|median|mode|range|iqr|quartile|outlier|standarddev'], way: 'hands', step: live('meanbeam', { values: [2, 4, 9] }), act: 'compare_level_cup', also: ['mean', 'median', 'mode', 'range', 'data', 'outlier', 'number', 'order'] },
  { id: 'boxes', on: ['boxplot|histogram'], way: 'picture', step: null, act: 'write_marker', also: ['data', 'range', 'median', 'quartile', 'frequency'] }, // (plain bars are neither of the two: the mind or the lesson draws them)
  { id: 'charts', on: ['frequency'], way: 'picture', step: live('chart', { mode: 'bar', values: [4, 7, 3, 6] }), act: 'write_marker', also: ['data', 'range', 'median', 'quartile'] },
  // sequences, sets, matrices, functions of later grades
  { id: 'nth-term', on: ['nthterm|arithseq'], way: 'table', step: live('pattern', { mode: 'arith', a: 3, d: 4, n: 5 }), act: 'slip_count_the_posts', also: ['sequence', 'arithseq', 'minus', 'times', 'number', 'term'], no: ['geoseq'] },
  { id: 'geo-term', on: ['geoseq'], way: 'table', step: live('pattern', { mode: 'geo', a: 3, r: 2, n: 5 }), act: 'write_marker', also: ['sequence', 'nthterm', 'term'], no: ['arithseq'] },
  { id: 'arith-geo', on: ['arithseq', 'geoseq'], way: 'compare', act: 'write_marker', also: ['sequence'] },
  { id: 'sequence', on: ['sequence'], way: 'table', step: live('pattern', { mode: 'arith', a: 3, d: 4, n: 5 }), act: 'slip_count_the_posts', also: ['term', 'number', 'order'] },
  { id: 'empty-set', on: ['emptyset'], way: 'hands', act: 'write_marker', also: ['set', 'zero', 'number'] },
  { id: 'sets', on: ['venn|union|intersection|complementset|subset'], way: 'picture', step: live('venn', { a: 8, b: 6, both: 3, A: 'كرة', B: 'سباحة' }), act: 'write_marker', also: ['union', 'intersection', 'set', 'complement', 'complementset', 'venn', 'subset', 'member'], no: ['line', 'point', 'graph', 'xaxis', 'yaxis', 'system', 'slope'] },
  { id: 'matrix', on: ['matrix'], way: 'steps', step: live('matrix', { A: [[1, 2], [3, 4]], B: [[2, 0], [1, 2]], op: 'mul' }), act: 'part_the_rows', also: ['times', 'plus'] },
  { id: 'vector', on: ['vector'], way: 'act', step: live('transform', { points: [[0, 0], [2, 0], [0, 1]], t: { kind: 'translate', dx: 3, dy: 2 } }), act: 'write_marker', also: ['plus', 'length', 'point'] },
];
void lesson;

/** His own scenes, asked for by what is seen in them («قص الدائرة شرايح ورصهم مستطيل»): no name of an idea needed. */
const SEEN = [
  { id: 'pythagoras', re: /مربع\S* (?:\S+ ){0,2}?(?:علي|فوق) (?:\S+ )?(?:ال)?(?:ضلع|اضلاع)|مربع\S* (?:ال)?(?:صغار|صغيره|صغيرين) .*مربع (?:ال)?كبير|فيثا ?غور\S* (?:\S+ ){0,2}?بال?(?:مربعات|مربع)/, way: 'picture', step: live('triangle', { mode: 'pyth', a: 3, b: 4 }), act: 'write_marker' },
  { id: 'pythagoras', re: /(?:ال)?سلم (?:\S+ ){0,2}?(?:(?:علي|عند|جنب) (?:ال)?|و(?:ال)?)(?:جدار|حايط|طوفه|بيت)/, way: 'story', step: live('triangle', { mode: 'pyth', a: 3, b: 4 }), act: 'write_marker' },
  { id: 'circle-area', re: /(?=.*(?:داير|بيتزا|كيك))(?=.*(?:شرايح|شريحه|قطع|قص))(?=.*مستطيل)/, way: 'picture', step: live('circle', { r: 3, mode: 'area' }), act: 'write_marker' },
  { id: 'circle-round', re: /(?:خيط|حبل|شريط) (?:\S+ ){0,2}?(?:حول|حوالي|علي) (?:ال)?(?:داير|عجل|تاير|علب|كوب)|(?:دحرج|تتدحرج|يتدحرج|حرك\S*|لف) (?:ال)?(?:عجل|تاير|داير|دولاب)\S*(?=.*(?:محيط|لفه|طول|خط))|(?:عجل|تاير|دولاب)\S* (?:ي|ت)(?:مشي|لف|تدحرج|دور|دحرج|كمل)\S*/, way: 'picture', step: live('circle', { r: 3, mode: 'circumference' }), act: 'roll_out_the_wheel' },
  { id: 'arc', re: /(?=.*(?:بيتزا|كيك|فطيره))(?=.*(?:قطاع|قوس|360|زاوي))/, way: 'picture', step: live('circle', { r: 5, mode: 'arc', deg: 90 }), act: 'write_marker' },
  { id: 'chance-coins', re: /(?=.*(?:قطعتين|قطعتي|عملتين) ?(?:ال)?(?:نقد|نقود|معدنيه|عمله)?)(?=.*(?:شجر|نواتج|احتمال|ارم|رمي))/, way: 'picture', step: live('chance', { mode: 'coins', n: 2, heads: 2 }), act: 'write_marker' },
  { id: 'triangle-sum', re: /(?=.*زوايا (?:ال)?مثلث)(?=.*(?:خط مستقيم|جنب بعض|نص داير|180))/, way: 'hands', step: live('triangle', { mode: 'sum', A: 50, B: 60 }), act: 'top_angle_arms' },
  { id: 'parabola-root', re: /(?:منحني|قطع (?:ال)?مكاف\S*|دال\S* (?:ال)?تربيعي\S*) (?:\S+ ){0,3}?(?:يقطع|يقص|يلمس|تقاطع\S*) (?:مع )?(?:محور )?(?:ال)?سينات/, way: 'picture', step: live('graph', { mode: 'quad', a: 1, b: -5, c: 6 }), act: 'write_marker' },
  { id: 'slope', re: /(?:درج|جبل|منحدر|رامب|طلعه|سلم درج)(?= |$).*(?:ميل|يميل)|(?:ميل).* (?:درج|جبل|منحدر|رامب)(?= |$)/, way: 'picture', step: live('graph', { mode: 'line', m: 2, c: 1 }), act: 'one_across_then_climb' },
  { id: 'trig', re: /(?=.*مثلث)(?=.*مقابل)(?=.*مجاور)(?=.*وتر)/, way: 'picture', step: live('triangle', { mode: 'trig', a: 3, b: 4, fn: 'sin' }), act: 'write_marker' },
  { id: 'mean', re: /(?=.*ميزان)(?=.*(?:متوسط|وسط حسابي|معدل))/, way: 'hands', step: live('meanbeam', { values: [2, 4, 9] }), act: 'compare_level_cup' },
  { id: 'similar', re: /مثلث\S* (?:\S+ ){0,4}?و?(?:كبر|صغر|كبره|كبرهم|نكبر)(?= |$)/, way: 'compare', step: live('transform', { points: [[1, 1], [3, 1], [1, 2]], t: { kind: 'dilate', k: 2 } }), act: 'write_marker' },
  { id: 'cylinder', re: /اسطوان\S* .*(?:تنبسط|تنفرد|تنفتح|تنفرش|مستطيل)|(?:افرد|افرش) (?:ال)?اسطوان/, way: 'picture', step: { name: 'solid_3d', input: { op: 'show', solid: 'cylinder', animate: 'unfold' } }, act: 'write_marker' },
  { id: 'cylinder', re: /اسطوان\S* .*(?:لفف|لفها|دورها|يدور|تدور|من كل جهه)/, way: 'picture', step: { name: 'solid_3d', input: { op: 'show', solid: 'cylinder', animate: 'spin' } }, act: 'write_marker' },
  { id: 'arc', re: /(?:زاوي\S*)(?: \S+){0,4}? (?:ال)?(?:قوس|قطاع)(?: \S+){0,3}? (?:يكبر|يزيد|يطول|يصغر|يتغير)|(?:قوس|قطاع)(?: \S+){0,3}? (?:يكبر|يزيد|يطول)(?: \S+){0,3}? زاوي/, way: 'picture', step: live('circle', { r: 5, mode: 'arc', deg: 90 }), act: 'write_marker' },
];
/** «قص …», «لف …», «دحرج …», «سو حركه …»: he wants to see it, as «ارسم» does. */
const SEEN_WISH = /^(?:(?:ممكن|يلا|تعال|ابغاك|اريدك|ابيك) )?(?:ارسم|رسم|وري\S*|ور(?:هم|نا)|بين|وضح|مثل|حرك|قص|قطع|قسم|لف|لفف|لفوا|دحرج|سو|سوي|عيد|اعرض|فرج|حط|افرد|افرش|خل|خلي|اقطع|ركب|كبر|ارمي|نبغي|باغي)(?= |$)/;
/** «افتح الأسطوانة وخلها تنبسط»: opening it is showing it. */
const OPEN_SHAPE = /^افتح (?:لنا |لهم )?(?:ال)?(?:اسطوان|مكعب|هرم|منشور)/;
const PROGRAMS = /(?:ملف|صفحه|سلايد|شريحه رقم|بوربوينت|وورد|اكسل|متصفح)/;
/** «ارسم منحنى س تربيع ناقص ٤س زائد ٣ وبين وين يقطع محور السينات»: his own curve. */
function curveIn(t) {
  if (!/تربيع/.test(t) || !/^(?:ارسم|رسم|وري\S*|ور(?:هم|نا)|مثل)(?= )/.test(t)) return null;
  const hit = quadIn(t.replace(/^\S+ /, '')); if (!hit || !/^(?:(?:لنا|لهم|لي|حالهم|للشباب|للطلاب|للصف|ص|صاد|يساوي|تساوي|(?:ال)?راس|و?الراس|نقطه|وحده|(?:ال)?منحني|(?:ال)?داله|(?:ال)?داله التربيعيه|(?:ال)?قطع|(?:ال)?مكافي|بياني\S*|علي|(?:ال)?شبكه|(?:ال)?سبوره|(?:ال)?شاشه|و?بين|و?وضح|و?وري|عليه|عليها|وين|يقطع|تقطع|محور|(?:ال)?سينات|(?:ال)?راس|راسه|راسها|نقطه|نقاط|(?:ال)?تقاطع|قدامهم|لو|سمحت|ل) ?)*$/.test(hit.rest.trim())) return null;
  const [a, b, c] = [hit.f.a, hit.f.b, hit.f.c].map((x) => x.v); if (![a, b, c].every((x) => Number.isInteger(x) && Math.abs(x) <= 40)) return null;
  return { id: 'parabola-root', way: 'picture', step: live('graph', { mode: 'quad', a, b, c }), act: 'write_marker' };
}
const SOLID_SAID = [['triangular_prism', 'منشور (?:ال)?ثلاثي'], ['hexagonal_prism', 'منشور (?:ال)?سداسي'], ['cuboid', 'متوازي (?:ال)?مستطيلات'], ['cube', 'مكعب'], ['square_pyramid', 'هرم(?: (?:ال)?رباعي)?'], ['triangular_pyramid', 'هرم (?:ال)?ثلاثي'], ['cylinder', 'اسطوان\\S*'], ['cone', 'مخروط']];
/** «لف لهم المنشور الثلاثي وافتحه عشان يشوفوا الشبكة» */
function netIn(t) {
  if (!SEEN_WISH.test(t) && !OPEN_SHAPE.test(t) || !/(?:شبك|افتحه|افتحها|افرد|تنفتح|ينفتح|تنفرد|ينفرد|تنبسط|ينبسط)/.test(t) || PROGRAMS.test(t) || /\d/.test(t)) return null;
  const k = [...SOLID_SAID].reverse().find(([, re]) => new RegExp(`(?:^| )(?:و|ل|لل)?(?:ال)?${re}(?= |$)`).test(t)) || null; const kind = /منشور (?:ال)?ثلاثي/.test(t) ? 'triangular_prism' : /هرم (?:ال)?ثلاثي/.test(t) ? 'triangular_pyramid' : k?.[0];
  return kind ? { id: 'net', way: 'picture', step: { name: 'solid_3d', input: { op: 'show', solid: kind, animate: 'unfold' } }, act: 'write_marker' } : null;
}
/** «كبر لهم المثلث بمعامل ٣ من نقطة الأصل» */
function biggerIn(t) {
  const m = /^(?:كبر|كبروا|تكبير|ارسم تكبير)(?: (?:لهم|لنا|حالهم))? (?:ال)?(?:مثلث|شكل) (?:ب|ب ?(?:ال)?)?معامل(?: تكبير)? (2|3|4|اثنين|ثلاثه|اربعه)(?: (?:من|حول|مركزه) (?:(?:ال)?نقطه )?(?:ال)?(?:اصل|صفر))?(?: و?(?:وري|ور|بين)\S*(?: \S+){0,2})?$/.exec(t); if (!m) return null;
  return { id: 'enlarge', way: 'picture', step: live('transform', { points: [[1, 1], [3, 1], [1, 2]], t: { kind: 'dilate', k: { اثنين: 2, ثلاثه: 3, اربعه: 4 }[m[1]] || Number(m[1]) } }), act: 'write_marker' };
}
/** «متتالية تتضاعف ٣ و ٦ و ١٢ و ٢٤ في جدول»: his own pattern. */
function patternIn(t) {
  if (!SEEN_WISH.test(t) || !/(?:متتالي|متتابع|متسلسل|نمط|جدول)/.test(t)) return null;
  const m = /(?:^| )(\d+) و ?(\d+) و ?(\d+)(?: و ?(\d+))?(?= |$)/.exec(t); if (!m || /\d/.test(t.replace(m[0], ' '))) return null;
  const x = m.slice(1).filter((v) => v !== undefined).map(Number); const d = x[1] - x[0]; const r = x[1] / x[0];
  if (x.every((v, i) => !i || v - x[i - 1] === d) && d) return { id: 'sequence', way: 'table', step: live('pattern', { mode: 'arith', a: x[0], d, n: 5 }), act: 'slip_count_the_posts' };
  return Number.isInteger(r) && r > 1 && r <= 5 && x[0] * r ** 4 < 10000 && x.every((v, i) => !i || v === x[i - 1] * r) ? { id: 'sequence', way: 'table', step: live('pattern', { mode: 'geo', a: x[0], r, n: 5 }), act: 'write_marker' } : null;
}
/** @returns {object|null} the scene he described, when nothing in the sentence asks for other numbers */
function seenScene(text) {
  const t = normalize(text).replace(/(?:^| )(?:يا )?خلفون(?= |$)/g, ' ').replace(/\s+/g, ' ').trim();
  const own = curveIn(t) || netIn(t) || biggerIn(t) || patternIn(t); if (own) return own;
  if (!(SEEN_WISH.test(t) || OPEN_SHAPE.test(t)) || PROGRAMS.test(t) || meaningOf(t)?.nums.length || /\d/.test(t.replace(/\b90\b/g, ''))) return null;
  return SEEN.find((x) => x.re.test(t)) || null;
}

/** The way he names himself, however he says it: «خبرهم قصة عن …», «سو لهم جدول», «قارن بين …», «خل طالبين يمثلوا …». */
const HIS_WORD = [
  ['story', /(?:^| )(?:ب)?(?:ال)?(?:قصه|حكايه|سالفه)(?= |$)/], ['act', /(?:^| )(?:ي|و)?(?:مثلو\S*|بالتمثيل)(?= |$)|(?:طالب|طالبين|طلاب|شباب) (?:\S+ ){0,2}?(?:يطلع\S*|يوقف\S*|يقوم\S*) قدام/],
  ['compare', /(?:^| )(?:قارن\S*|يقارن\S*|مقارنه|بالمقارنه|(?:الاثنين|الحلين|الطريقتين|الشكلين)(?: \S+)? جنب بعض)(?= |$)/], ['table', /(?:^| )(?:ب|في )?(?:ال)?جدول(?= |$)(?! تكراري)/],
  ['steps', /(?:^| )(?:خطوه (?:ب)?خطوه|بالخطوات|وحده وحده)(?= |$)/], ['question', /(?:^| )(?:اسالهم|بالاسيله|(?:لا|بدون ما) تعط\S* (?:ال)?(?:جواب|حل))(?= |$)/],
  ['picture', /(?:^| )(?:ارسم\S*|بالرسم|برسمه?|بالبلاطات|شكل فن)(?= |$)/],
];
const hisWord = (text) => { const t = normalize(text); return HIS_WORD.find(([, re]) => re.test(t))?.[0] || wayFromWords(text); };

/** How he asks can matter more than what about: a difference is seen side by side, a use is a story, a mistake is shown and broken. */
/** «متى نستخدم …»: which tool fits is seen best with two examples side by side. */
const METHOD = /^(?:pythagoras|quadformula|sinerule|cosinerule|elimination|substitution|factorise|trig|sine|cosine|tangent|mean|median|mode|tree|enlarge)$/;
const byAsk = (m) => (m.ask === 'when' && m.ideas.some((x) => METHOD.test(x)) ? 'compare' : m.ideas.includes('discriminant') ? 'compare' : BY_ASK[m.ask] || null);
const BY_ASK = { diff: 'compare', use: 'story', mistake: 'example', who: 'story' };

/** Words in a wish that ask for the drawing itself, or point at a part of it: they change nothing. */
const SHOW_WORDS = new Set(normalize('مار تقاطع بدا بدايه شوي حل طريقه بين تكلم س ص رسم رسمه بالرسم تمثيل بالتمثيل شرح درس كيف وين طلع طلعت جات جت يطلع حط حطها حال قدام بالمربعات مربعات مربع ضلع القطع خطوه خطوات شاشه شكل صوره حركه مثال بمثال مرسوم المركز مركز صاعد نازل يتوازن تتوازن توازن ميزان الميزان بالميزان موازنه').split(' '));

const fits = (r, m, shown) => {
  if (r.asks === 'show' && !shown) return false;
  if (r.ask && (shown ? !r.ask.some((x) => ['what', 'how', 'find'].includes(x)) : !r.ask.includes(m.ask))) return false;
  if (r.no?.some((x) => m.ideas.includes(x))) return false;
  if (r.rest && !r.rest.some((x) => m.rest.includes(x))) return false;
  if (r.on.length === 2 && r.on[0] === r.on[1]) return r.on[0].split('|').some((x) => m.ideas.includes(x));
  const used = [];
  return r.on.every((alt) => { const hit = alt.split('|').find((x) => m.ideas.includes(x) && !used.includes(x)); if (hit) used.push(hit); return Boolean(hit); });
};

/** The equation, line or inequality he says inside a sentence («ارسم حل س أصغر من ٣ قدامهم»): {expr, idea, rest}, or null. */
export function exprIn(text) {
  const tokens = normalize(text).split(' ');
  for (let size = Math.min(tokens.length, 18); size >= 3; size -= 1) {
    for (let i = 0; i + size <= tokens.length; i += 1) {
      const part = tokens.slice(i, i + size); if (!/^(?:س|سين|ص|صاد|سالب|ناقص|\d.*|[\u0621-\u064a]{2,8})$/.test(part[0])) continue;
      const e = spokenToMath(part.join(' ')); if (!e || !/[=<>]/.test(e) || !/[سصxy]/.test(e) || !/[\dسصxy]\)?$/.test(e) || /^[=<>*/+]/.test(e)) continue;
      const idea = /[<>]/.test(e) ? 'المتباينه' : /^ص =/.test(e) ? 'المستقيم ص يساوي م س زايد ج' : 'المعادله';
      return { expr: e, words: part.join(' '), idea, rest: [...tokens.slice(0, i), ...tokens.slice(i + size)].join(' ') };
    }
  }
  return null;
}

/** The teacher's own numbers put into the scene; null when he said numbers that it cannot take. */
function withHisNumbers(r, text, m, own) {
  const nums = m.nums.filter((x) => /^\d/.test(x));
  const said = normalize(text);
  if (own) {
    if (r.read === 'ray') { const k = /^س (<=|>=|<|>) (- )?(\d+)$/.exec(own.expr); return k ? live('graph', { mode: 'ray', at: Number(`${k[2] ? '-' : ''}${k[3]}`), op: k[1] }) : null; }
    if (r.read === 'line') { const l = readLine(own.words); return l && l.m.d <= 4 && Math.abs(l.m.v) <= 5 && Number.isInteger(l.c.v) && Math.abs(l.c.v) <= 8 ? live('graph', { mode: 'line', m: l.m.v, c: l.c.v }) : null; }
    if (r.read === 'equation') { const e = own.expr.replace(/\s+/g, '').replace(/س/g, 'x'); return /^[-+\dx().*/]+=[-+\dx().*/]+$/.test(e) && /^[^x]*x[^x]*=?[^x]*x?[^x]*$/.test(e) ? { name: 'live_explain', input: { kind: /ميزان/.test(said) ? 'balance' : 'equation', equation: e } } : null; }
    return null;
  }
  if (r.read === 'solid') { const kind = ['cylinder', 'cone', 'sphere', 'pyramid', 'prism'].find((x) => m.ideas.includes(x)); return { name: 'solid_3d', input: { op: 'show', solid: { pyramid: 'square_pyramid', prism: 'triangular_prism' }[kind] || kind, ...(m.ideas.includes('surface') || m.ideas.includes('lateral') ? { animate: 'unfold' } : {}) } }; }
  if (r.read === 'percent') { const n = nums.map(Number); return n.length === 1 && n[0] > 0 && n[0] <= 100 ? live('percent', { p: n[0] }) : n.length ? null : r.step; }
  if (r.read === 'circle') { const x = /(?:نصف (?:ال)?قطر\S*|نص (?:ال)?قطر\S*|نق) (\d+)/.exec(said); if (x && Number(x[1]) <= 20) return live('circle', { ...r.step.input.data, r: Number(x[1]) }); }
  if (r.read === 'trig') { const fn = m.ideas.includes('cosine') ? 'cos' : m.ideas.includes('tangent') ? 'tan' : 'sin'; if (!nums.length) return live('triangle', { ...r.step.input.data, fn }); }
  if (r.read === 'chance' && !nums.length) return m.ideas.includes('dice') ? live('chance', { mode: 'dice', faces: [2, 4, 6], label: 'عدد زوجي' }) : r.step;
  if (r.read === 'transform' && !nums.length) return live('transform', { points: [[1, 1], [3, 1], [1, 2]], t: m.ideas.includes('rotation') ? { kind: 'rotate', angle: 90 } : m.ideas.includes('translation') ? { kind: 'translate', dx: 3, dy: 2 } : m.ideas.includes('enlargement') ? { kind: 'dilate', k: 2 } : { kind: 'reflect', line: 'y' } });
  return nums.length ? null : r.step || null;
}

/** What a kind of question is called in the memory of ways: how he asks and the maths it names. */
export const kindOf = (m) => `${String(m.ask).replace(/^show:.*/, 'show')}|${[...m.ideas].sort().join(',')}`;

/**
 * What a rule's drawing does NOT show, though its idea is in the words: an enlargement is not «تطابق», a square of side 5 is not a
 * cube root, two lines are not a line and a curve. Drawn at once in front of the class it would be the wrong picture; these go to
 * the mind with the way only.
 */
const NOT_THIS = {
  similar: /تطابق|متطابق|مساح|حجم/, root: /تكعيب/, area: /متوازي|معين|شبه|سطح|جانبي|مركب|مظلل|مساحه معلوم|مساحته/, slope: /منحن|عمودي|متعامد/, 'slope-zero': /عمودي|متعامد/, 'line-draw': /منحن/, 'line-form': /عمودي|متعامد/,
  system: /منحن|تربيع|دايره/, 'system-graph': /منحن|تربيع|دايره/, 'system-substitution': /منحن|تربيع|دايره/, expand: /قوسين|القوسين|مربع كامل|تربيع/, factor: /مشترك|مربعين|تكعيب/, prime: /مضاعف|قاسم|مشترك|بيانات/,
  fraction: /قسم|ضرب|طرح|عشري/, 'fraction-add': /قسم|ضرب|طرح/, variable: /بيانات|متغيرين/, mean: /وسيط|منوال|مدي|ربيع|متطرف|شاذ|انحراف/, chance: /حدثين|فضاء|مشروط|مستقل|متتابع|بدون ارجاع/, 'negative-add': /طرح|ضرب|قسم/,
  vector: /جمع|طرح|طول|مقدار|بين نقط/, matrix: /جمع|طرح|محدد|معكوس|نظير/, transform: /تماثل/, arc: /محيط/, solid: /مبتور|مقطوع|مركب/, trig: /قانون|جيوب/, 'quad-formula': /عدد (?:ال)?حلول/, 'parabola-root': /عدد (?:ال)?حلول/,
};
/** A number he said that the drawing would leave out («مقسمه ثمان قطع» on a quarter): not his drawing. */
function leavesOut(text, step) {
  if (!step || step.input?.kind === 'pattern') return false;
  const shown = new Set(JSON.stringify(step.input).match(/\d+(?:\.\d+)?/g) || []); if (step.input?.kind === 'circle' && step.input.data?.deg) shown.add(String(360 / step.input.data.deg));
  return (withDigits(text).match(/(?<![\d.])\d+(?:\.\d+)?/g) || []).some((n) => !shown.has(n));
}

/**
 * The way, the scene and the move for what he asks.
 * @param {string} text
 * @param {{rank?: WayMemory, lessonWay?: {way?: string, scene?: object, act?: string}|null}} [o] lessonWay: what the grade 9–10 lessons say for it (core/om-teach.js), when they know the lesson
 * @returns {{id: string, way: string, step: object|null, act: string|null, sure: boolean, wish: boolean, kind: string, learned?: boolean}|null}
 */
export function rightWay(text, { rank = null, lessonWay = null } = {}) {
  const seen = seenScene(text);
  if (seen) {
    const kind = `seen|${seen.id}:${seen.way}`; const known = rank?.best(kind, seen.way) || null; const way = hisWord(text) || known?.way || seen.way;
    const less = leavesOut(text, seen.step); // (the mind draws it with his numbers)
    return { id: seen.id, way, step: less ? null : seen.step, act: seen.act, fits: true, sure: !known?.other && !less, wish: true, kind, ...(known ? { learned: true } : {}) };
  }
  const own = exprIn(text); const said = own ? `${own.rest} ${own.idea}` : text;
  const w = meaningOf(said, { wish: true }); const wish = w?.ideas.length ? w : null;
  const m = wish || meaningOf(said);
  const asked = hisWord(text); // «بقصة», «خطوة خطوة»: his own word is the way
  const named = asked && (asked !== 'picture' || wish) ? { id: `his:${asked}`, way: asked, step: null, act: null, fits: true, sure: false, wish: true, kind: `his|${asked}` } : null;
  if (!m || !m.ideas.length || (!m.strong && !wish)) return named;
  const kind = kindOf(m);
  const r = RIGHT_WAYS.find((x) => fits(x, m, Boolean(wish)));
  const known = rank?.best(kind, r?.way) || null;
  if (!r && !known && !lessonWay?.way) return named;
  // (which tool to use when, and where life needs it: a drawing of the thing itself does not show that)
  const bare = m.ask === 'use' || (m.ask === 'when' && m.ideas.some((x) => METHOD.test(x) && x !== 'pythagoras'));
  const other = Boolean(r && NOT_THIS[r.id]?.test(normalize(text)));
  const step = r?.step && !other && !(bare && !m.ideas.includes('discriminant')) ? withHisNumbers(r, text, m, own) : null;
  const way = asked || known?.way || (lessonWay?.way && wayById(lessonWay.way) ? lessonWay.way : null) || byAsk(m) || r?.way || 'picture';
  const extra = r ? ownIdeas(m.ideas).filter((x) => !r.on.some((alt) => alt.split('|').includes(x)) && !r.also.includes(x)) : ['?'];
  const odd = m.rest.filter((x) => !SHOW_WORDS.has(x) && !(r?.rest || []).includes(x));
  const same = !asked || way === r?.way || way === 'picture' || way === 'steps';
  return { id: r?.id || kind, way, step, act: (lessonWay?.act || r?.act) ?? null, fits: !extra.length, sure: Boolean(wish && step && !extra.length && !odd.length && same && !known?.other && !(/^[^|]*diff/.test(m.key) && r?.way !== 'compare')), wish: Boolean(wish), kind, ...(known ? { learned: true } : {}) };
}

/** The pick as one line for the mind. */
export function wayLine(p) {
  if (!p || (!p.fits && !p.learned)) return ''; // a sentence that says more than the rule knows: the mind picks
  const w = wayById(p.way);
  const scene = !p.step ? '' : p.step.name === 'stage' ? `، stage template ${p.step.input.template}` : `، live_explain ${p.step.input.kind}${p.step.input.data?.mode ? ` ${p.step.input.data.mode}` : ''}`;
  return `[الأنسب لهالسؤال${p.learned ? ' (جربناه مع صفوفه)' : ''}: ${w.ar} (${w.id})${p.wish || p.step ? scene : ''}${p.act ? `، act ${p.act}` : ''}. إذا يكفيه الكلام جاوب بالكلام]`;
}

/** What worked with his classes for each kind of question. One small table: joined with the one on his other PC. */
export class WayMemory {
  constructor(data = {}, { now = () => Date.now() } = {}) {
    this.now = now; this.rows = {};
    this.merge(data);
  }

  toJSON() { return { rows: this.rows }; }
  size() { return Object.keys(this.rows).length; }

  /** ok: they got it (true) or they did not (false). */
  note(textOrKind, way, ok) {
    const kind = String(textOrKind).includes('|') ? String(textOrKind) : (() => { const m = wishOf(textOrKind) || meaningOf(textOrKind); return m?.ideas.length ? kindOf(m) : ''; })();
    if (!kind || !wayById(way)) return false;
    const row = (this.rows[kind] ||= {}); const c = (row[way] ||= [0, 0, 0]);
    c[ok ? 0 : 1] += 1; c[2] = this.now();
    const keys = Object.keys(this.rows); if (keys.length > 600) delete this.rows[keys.sort((a, b) => Math.max(...Object.values(this.rows[a]).map((x) => x[2])) - Math.max(...Object.values(this.rows[b]).map((x) => x[2])))[0]];
    return true;
  }

  /** The way to take for this kind, or null when the rule's own is as good. other: it is not the rule's. */
  best(kind, usual) {
    const row = this.rows[kind]; if (!row) return null;
    const score = (id) => { const [y = 0, n = 0] = row[id] || []; return (y + 1) / (y + n + 2) + (id === usual ? 0.05 : 0); };
    const tried = Object.keys(row);
    const top = [...tried].sort((a, b) => score(b) - score(a))[0];
    if (score(top) > 0.5) return { way: top, other: Boolean(usual) && top !== usual };
    const bad = usual && row[usual] && row[usual][1] - row[usual][0] >= 2; // twice more misses than hits: another way, lower on the ladder
    if (!bad) return null;
    const order = ['hands', 'picture', 'story', 'act', 'table', 'compare', 'steps', 'question', 'example', 'reverse'];
    const next = order.find((id) => !row[id]) || top;
    return next === usual ? null : { way: next, other: true };
  }

  merge(data) {
    let n = 0;
    for (const [kind, row] of Object.entries(data?.rows || {}).slice(0, 1200)) {
      if (typeof row !== 'object' || kind.length > 300) continue;
      for (const [way, c] of Object.entries(row || {})) {
        if (!wayById(way) || !Array.isArray(c)) continue;
        const clean = c.slice(0, 3).map((x) => Math.max(0, Number(x) || 0)); const mine = this.rows[kind]?.[way];
        if (!mine || clean[0] + clean[1] > mine[0] + mine[1]) { (this.rows[kind] ||= {})[way] = clean; n += 1; }
      }
    }
    return n;
  }
}
export const WAY_NAMES = Object.fromEntries(WAYS.map((w) => [w.id, w.ar]));
