/**
 * Safe, zero-eval quick math evaluator for the AeroIsland Utility Bar.
 * Supports:
 * - "18% of 4500"
 * - "4500 + 18%", "4500 - 15%"
 * - Standard arithmetic: +, -, *, /, ^, parentheses, decimals
 * - Common helpers: sqrt(144), abs(-5), pi
 */
export function evaluateQuickMath(raw: string): string | null {
  const input = raw.trim().toLowerCase().replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/');
  if (!input) return null;

  // "X% of Y"
  const pctOf = input.match(/^(-?\d+(?:\.\d+)?)\s*%\s*of\s*(-?\d+(?:\.\d+)?)$/);
  if (pctOf) {
    const val = (parseFloat(pctOf[1]) / 100) * parseFloat(pctOf[2]);
    return formatNumber(val);
  }

  // "Y + X%" or "Y - X%"
  const pctAdd = input.match(/^(-?\d+(?:\.\d+)?)\s*([+-])\s*(-?\d+(?:\.\d+)?)\s*%$/);
  if (pctAdd) {
    const base = parseFloat(pctAdd[1]);
    const pct = parseFloat(pctAdd[3]) / 100;
    const val = pctAdd[2] === '+' ? base * (1 + pct) : base * (1 - pct);
    return formatNumber(val);
  }

  // Pre-normalize constants & sqrt/abs safely
  const expr = input
    .replace(/\bpi\b/g, String(Math.PI))
    .replace(/sqrt\s*\(([^()]+)\)/g, (_, inner) => {
      const r = evalArithmetic(inner);
      return r !== null && r >= 0 ? String(Math.sqrt(r)) : 'NaN';
    })
    .replace(/abs\s*\(([^()]+)\)/g, (_, inner) => {
      const r = evalArithmetic(inner);
      return r !== null ? String(Math.abs(r)) : 'NaN';
    });

  if (!/^[0-9+\-*/^().\s]+$/.test(expr)) return null;
  const val = evalArithmetic(expr);
  if (val === null || !Number.isFinite(val)) return null;
  return formatNumber(val);
}

function formatNumber(val: number): string {
  if (Number.isInteger(val)) return val.toLocaleString('en-US');
  return Number(val.toFixed(6)).toLocaleString('en-US', { maximumFractionDigits: 6 });
}

// Recursive descent arithmetic parser (no eval / Function)
function evalArithmetic(expr: string): number | null {
  let i = 0;
  const s = expr.replace(/\s+/g, '');

  function parseExpr(): number {
    let left = parseTerm();
    while (i < s.length && (s[i] === '+' || s[i] === '-')) {
      const op = s[i++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (i < s.length && (s[i] === '*' || s[i] === '/')) {
      const op = s[i++];
      const right = parsePower();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (i < s.length && s[i] === '^') {
      i++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (s[i] === '+') {
      i++;
      return parseUnary();
    }
    if (s[i] === '-') {
      i++;
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (s[i] === '(') {
      i++;
      const val = parseExpr();
      if (s[i] !== ')') return NaN;
      i++;
      return val;
    }
    const start = i;
    while (i < s.length && /[0-9.]/.test(s[i])) i++;
    if (i === start) return NaN;
    return parseFloat(s.slice(start, i));
  }

  const out = parseExpr();
  if (i !== s.length || Number.isNaN(out)) return null;
  return out;
}
