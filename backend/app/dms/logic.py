"""
Unit I — Propositional logic.

A small recursive-descent parser for formulas, an evaluator, truth tables with every
sub-formula as its own column, classification (tautology / contradiction / contingency),
logical equivalence with a counterexample, canonical DNF/CNF, and the four forms of an
implication (conditional, converse, inverse, contrapositive).

Grammar (lowest to highest precedence; → is right-associative):
    iff      := implies ( '↔' implies )*
    implies  := or ( '→' implies )?
    or       := xor ( '∨' xor )*
    xor      := and ( '⊕' and )*
    and      := not ( '∧' not )*
    not      := '¬' not | atom
    atom     := VARIABLE | 'T' | 'F' | '(' iff ')'
ASCII spellings are accepted: ! ~ not, & and, | or, ^ xor, -> => implies, <-> <=> iff, 1/0/true/false.
"""
from __future__ import annotations

import itertools
import re
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple, Union

MAX_VARIABLES = 6

TOKEN = re.compile(r"\s*(<->|<=>|->|=>|↔|→|¬|∧|∨|⊕|[!~&|^()]|[A-Za-z_][A-Za-z0-9_]*|[01])")
WORDS = {"not": "¬", "and": "∧", "or": "∨", "xor": "⊕", "implies": "→", "iff": "↔",
         "true": "T", "false": "F", "1": "T", "0": "F"}
SYMBOLS = {"!": "¬", "~": "¬", "&": "∧", "|": "∨", "^": "⊕", "->": "→", "=>": "→", "<->": "↔", "<=>": "↔"}


class FormulaError(ValueError):
    pass


@dataclass(frozen=True)
class Var:
    name: str


@dataclass(frozen=True)
class Const:
    value: bool


@dataclass(frozen=True)
class Not:
    operand: "Node"


@dataclass(frozen=True)
class Binary:
    op: str  # ∧ ∨ ⊕ → ↔
    left: "Node"
    right: "Node"


Node = Union[Var, Const, Not, Binary]


def tokenize(text: str) -> List[str]:
    tokens, pos = [], 0
    text = text.strip()
    while pos < len(text):
        match = TOKEN.match(text, pos)
        if not match:
            raise FormulaError(f"Unexpected character '{text[pos]}' at position {pos + 1}")
        raw = match.group(1)
        pos = match.end()
        low = raw.lower()
        if low in WORDS:
            tokens.append(WORDS[low])
        elif raw in SYMBOLS:
            tokens.append(SYMBOLS[raw])
        elif raw in ("T", "F"):
            tokens.append(raw)
        else:
            tokens.append(raw)
    if not tokens:
        raise FormulaError("Enter a formula, e.g. (p → q) ∧ p → q")
    return tokens


class _Parser:
    def __init__(self, tokens: List[str]):
        self.tokens = tokens
        self.i = 0

    def peek(self) -> Optional[str]:
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def take(self, expected: Optional[str] = None) -> str:
        tok = self.peek()
        if tok is None:
            raise FormulaError("The formula ends too early")
        if expected and tok != expected:
            raise FormulaError(f"Expected '{expected}' but found '{tok}'")
        self.i += 1
        return tok

    def parse(self) -> Node:
        node = self.iff()
        if self.peek() is not None:
            raise FormulaError(f"Unexpected '{self.peek()}'")
        return node

    def iff(self) -> Node:
        node = self.implies()
        while self.peek() == "↔":
            self.take()
            node = Binary("↔", node, self.implies())
        return node

    def implies(self) -> Node:
        node = self.or_()
        if self.peek() == "→":
            self.take()
            return Binary("→", node, self.implies())
        return node

    def or_(self) -> Node:
        node = self.xor()
        while self.peek() == "∨":
            self.take()
            node = Binary("∨", node, self.xor())
        return node

    def xor(self) -> Node:
        node = self.and_()
        while self.peek() == "⊕":
            self.take()
            node = Binary("⊕", node, self.and_())
        return node

    def and_(self) -> Node:
        node = self.not_()
        while self.peek() == "∧":
            self.take()
            node = Binary("∧", node, self.not_())
        return node

    def not_(self) -> Node:
        if self.peek() == "¬":
            self.take()
            return Not(self.not_())
        return self.atom()

    def atom(self) -> Node:
        tok = self.take()
        if tok == "(":
            node = self.iff()
            self.take(")")
            return node
        if tok in ("T", "F"):
            return Const(tok == "T")
        if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", tok):
            return Var(tok)
        raise FormulaError(f"Unexpected '{tok}'")


def parse(text: str) -> Node:
    return _Parser(tokenize(text)).parse()


def variables(node: Node) -> List[str]:
    seen: List[str] = []

    def walk(n: Node) -> None:
        if isinstance(n, Var):
            if n.name not in seen:
                seen.append(n.name)
        elif isinstance(n, Not):
            walk(n.operand)
        elif isinstance(n, Binary):
            walk(n.left)
            walk(n.right)

    walk(node)
    return sorted(seen)


def evaluate(node: Node, env: Dict[str, bool]) -> bool:
    if isinstance(node, Var):
        return env[node.name]
    if isinstance(node, Const):
        return node.value
    if isinstance(node, Not):
        return not evaluate(node.operand, env)
    a, b = evaluate(node.left, env), evaluate(node.right, env)
    return {"∧": a and b, "∨": a or b, "⊕": a != b, "→": (not a) or b, "↔": a == b}[node.op]


PRECEDENCE = {"↔": 1, "→": 2, "∨": 3, "⊕": 4, "∧": 5}


def to_text(node: Node, parent: int = 0) -> str:
    if isinstance(node, Var):
        return node.name
    if isinstance(node, Const):
        return "T" if node.value else "F"
    if isinstance(node, Not):
        inner = to_text(node.operand, 6)
        return f"¬{inner}"
    prec = PRECEDENCE[node.op]
    text = f"{to_text(node.left, prec + (1 if node.op == '→' else 0))} {node.op} {to_text(node.right, prec)}"
    return f"({text})" if prec < parent else text


def subformulas(node: Node) -> List[Node]:
    """Compound sub-formulas in evaluation order (children before parents), without duplicates."""
    out: List[Node] = []

    def walk(n: Node) -> None:
        if isinstance(n, Not):
            walk(n.operand)
        elif isinstance(n, Binary):
            walk(n.left)
            walk(n.right)
        else:
            return
        if n not in out:
            out.append(n)

    walk(node)
    return out


@dataclass
class TruthTable:
    formula: str
    variables: List[str]
    columns: List[str]  # sub-formula columns; the last one is the whole formula
    rows: List[Tuple[List[bool], List[bool]]]  # (variable values, column values)
    classification: str
    satisfying_rows: int
    dnf: str
    cnf: str


def truth_table(text: str) -> TruthTable:
    node = parse(text)
    names = variables(node)
    if len(names) > MAX_VARIABLES:
        raise FormulaError(f"Use at most {MAX_VARIABLES} variables ({2 ** MAX_VARIABLES} rows).")
    parts = subformulas(node) or [node]
    rows = []
    minterms, maxterms = [], []
    for values in itertools.product([True, False], repeat=len(names)):  # textbook order: T first
        env = dict(zip(names, values))
        results = [evaluate(p, env) for p in parts]
        rows.append((list(values), results))
        literal = lambda n, v, pos: n if v == pos else f"¬{n}"  # noqa: E731
        if results[-1]:
            minterms.append("(" + " ∧ ".join(literal(n, v, True) for n, v in env.items()) + ")" if names else "T")
        else:
            maxterms.append("(" + " ∨ ".join(literal(n, v, False) for n, v in env.items()) + ")" if names else "F")
    true_count = sum(1 for _, r in rows if r[-1])
    classification = "tautology" if true_count == len(rows) else "contradiction" if true_count == 0 else "contingency"
    return TruthTable(
        formula=to_text(node),
        variables=names,
        columns=[to_text(p) for p in parts],
        rows=rows,
        classification=classification,
        satisfying_rows=true_count,
        dnf=" ∨ ".join(minterms) if minterms else "F",
        cnf=" ∧ ".join(maxterms) if maxterms else "T",
    )


@dataclass
class Equivalence:
    equivalent: bool
    left: str
    right: str
    counterexample: Optional[Dict[str, bool]]


def equivalent(a: str, b: str) -> Equivalence:
    na, nb = parse(a), parse(b)
    names = sorted(set(variables(na)) | set(variables(nb)))
    if len(names) > MAX_VARIABLES:
        raise FormulaError(f"Use at most {MAX_VARIABLES} variables.")
    for values in itertools.product([True, False], repeat=len(names)):
        env = dict(zip(names, values))
        if evaluate(na, env) != evaluate(nb, env):
            return Equivalence(False, to_text(na), to_text(nb), env)
    return Equivalence(True, to_text(na), to_text(nb), None)


def implication_forms(p: str, q: str) -> Dict[str, str]:
    """The conditional p → q and its three relatives, as formulas over P and Q."""
    return {
        "conditional": "P → Q",
        "converse": "Q → P",
        "inverse": "¬P → ¬Q",
        "contrapositive": "¬Q → ¬P",
        "p": p,
        "q": q,
    }
