"""
Unit V — Rooted trees.

A rooted tree is given by parent pointers (child → parent, the root has no parent). We verify it
really is a tree (exactly one root, every node reaches it, no cycles ⇒ n − 1 edges) and compute
the standard measures and traversals.
"""
from __future__ import annotations

from collections import deque
from typing import Dict, List, Optional


def analyse_tree(parent: Dict[str, Optional[str]]) -> Dict:
    nodes = list(parent)
    if not nodes:
        raise ValueError("The tree is empty.")
    for child, p in parent.items():
        if p is not None and p not in parent:
            raise ValueError(f"'{child}' points to unknown parent '{p}'.")
    roots = [n for n, p in parent.items() if p is None]
    if len(roots) != 1:
        raise ValueError(f"A rooted tree has exactly one root; found {len(roots)}.")
    root = roots[0]
    children: Dict[str, List[str]] = {n: [] for n in nodes}
    for child, p in parent.items():
        if p is not None:
            children[p].append(child)

    depth: Dict[str, int] = {root: 0}
    queue = deque([root])
    level_order: List[str] = []
    while queue:
        u = queue.popleft()
        level_order.append(u)
        for c in children[u]:
            if c in depth:
                raise ValueError("The parent links contain a cycle.")
            depth[c] = depth[u] + 1
            queue.append(c)
    if len(depth) != len(nodes):
        raise ValueError("Some nodes can't reach the root (the links contain a cycle).")

    pre: List[str] = []
    post: List[str] = []

    def walk(u: str) -> None:
        pre.append(u)
        for c in children[u]:
            walk(c)
        post.append(u)

    walk(root)
    leaves = [n for n in nodes if not children[n]]
    height = max(depth.values())
    arity = max((len(c) for c in children.values()), default=0)
    return {
        "root": root,
        "nodes": len(nodes),
        "edges": len(nodes) - 1,
        "height": height,
        "depth": depth,
        "children": children,
        "leaves": leaves,
        "internal": [n for n in nodes if children[n]],
        "preorder": pre,
        "postorder": post,
        "level_order": level_order,
        "levels": [[n for n in level_order if depth[n] == d] for d in range(height + 1)],
        "max_children": arity,
        "is_binary": arity <= 2,
        "facts": [
            f"{len(nodes)} vertices and {len(nodes) - 1} edges: every tree has exactly n − 1 edges.",
            f"Height {height}: the longest root-to-leaf path has {height} edges.",
            f"{len(leaves)} leaves and {len(nodes) - len(leaves)} internal vertices.",
            f"It is a {arity}-ary tree (no vertex has more than {arity} children)." if arity else "A single vertex.",
        ],
    }
