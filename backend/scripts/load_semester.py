"""
Load the real Semester III (Section C) timetable of the Dept. of CSE, Ramaiah Institute of
Technology, academic year 2026-27 (odd), into lockin. — replacing the sample workspace.

Source: CSE_3-4_2026-27.pdf, "Class time-table, Semester III, Section C, Room LHC 304,
term 24-08-2026 to 17-12-2026".

Run from backend/:  .venv/bin/python -m scripts.load_semester [--name "Your name"]
"""
from __future__ import annotations

import argparse
from datetime import date, datetime, time, timezone

from app.db.migrate import upgrade_to_head
from app.db.session import SessionLocal
from app.models import ClassSlot, Semester, Subject, Topic, User, UserPreferences
from app.schemas.profile import AvailabilityDayIn, AvailabilityIn
from app.services.demo import reset
from app.services.profile import _write_availability

COLLEGE = "Ramaiah Institute of Technology"
SEMESTER = ("Semester III · Section C", date(2026, 8, 24), date(2026, 12, 17))
ROOM = "LHC 304"

# key: (course name, code, colour). Each lab shares its theory course's colour.
SUBJECTS = {
    "MATHS": ("Laplace Transforms and Vector Space", "CS31", 3),
    "DDCO": ("Digital Design and Computer Organization", "CS32", 4),
    "DS": ("Data Structures", "CS33", 2),
    "OOP": ("Object Oriented Programming", "CS34", 5),
    "DMS": ("Discrete Mathematical Structures", "CS35", 1),
    "DSL": ("Data Structures Laboratory", "CSL36", 2),
    "OOPL": ("Object Oriented Programming Laboratory", "CSL37", 5),
    "UHV": ("Universal Human Values", "UHV38", 6),
    "AEC": ("Unix Shell Programming (AEC)", "CSAEC39", 8),
    "SKILL": ("Skill Lab-1", None, 7),
}

# Faculty from the course table.
STAFF = {
    "MATHS": "Dr. Bharathi M C",
    "DDCO": "Dr. Manjula R Chougala",
    "DS": "Nandini S B",
    "OOP": "Mamatha A",
    "DMS": "Dr. S. Seema",
    "UHV": "Swetha M",
    "AEC": "Priya K",
    "SKILL": "Industry expert",
}

# Unit-wise syllabus from the Semester III-IV scheme (same PDF): unit → main topics.
TOPICS = {
    "MATHS": [
        ("Unit I · Laplace transforms", ["Transforms of elementary functions", "Properties of Laplace transforms", "Transform of derivatives and integrals", "Multiplication by tⁿ, division by t"]),
        ("Unit II · Applications of Laplace transforms", ["Periodic functions", "Unit-step and unit-impulse functions", "Inverse transforms", "Convolution theorem", "Solving linear differential equations"]),
        ("Unit III · Z-transforms", ["Standard functions and properties", "Convergence", "Inverse Z-transform", "Difference equations and linear recurrences"]),
        ("Unit IV · Orthogonal projections", ["Vector spaces and the four fundamental subspaces", "QR factorisation", "Complete solution to Ax = b", "Least-squares approximation", "Quadratic forms, positive definite matrices"]),
        ("Unit V · Eigenvalue decomposition", ["Eigenvalues and eigenvectors", "Similarity and diagonalisation", "Symmetric, Hermitian and unitary matrices", "Singular value decomposition", "Principal component analysis"]),
    ],
    "DDCO": [
        ("Unit I · Logic functions and combinational circuits", ["Optimised implementation of logic functions", "Combinational circuit building blocks", "Lab: half and full adder in VHDL"]),
        ("Unit II · Flip-flops, registers and counters", ["Flip-flops", "Registers", "Counters", "Lab: JK flip-flop in VHDL"]),
        ("Unit III · Functional units and addressing modes", ["Functional units of a computer", "Addressing modes", "Lab: instruction execution on the MARIE simulator"]),
        ("Unit IV · Processor", ["Processor organisation", "Pipelining", "Lab: ALU design in Logisim"]),
        ("Unit V · Memory and I/O", ["Memory units", "I/O units", "Lab: memory operations in Logisim"]),
    ],
    "DS": [
        ("Unit I · Basic concepts", ["Structures and self-referential structures", "Polynomials", "Sparse matrices", "Stacks"]),
        ("Unit II · Queues", ["Circular queues", "Linked lists and their variations"]),
        ("Unit III · Trees", ["Binary trees", "Types of binary trees"]),
        ("Unit IV · Priority queues", ["Priority queues", "Graph traversals"]),
        ("Unit V · Sorting", ["Sorting techniques", "Hashing"]),
    ],
    "OOP": [
        ("Unit I · Introduction to Java", ["Bytecode and Java buzzwords", "Data types, variables, arrays, control statements", "The three OOP principles", "Classes, objects, methods and constructors", "this and garbage collection"]),
        ("Unit II · Methods, classes and inheritance", ["Overloading and argument passing", "Access control, static and final", "Nested and inner classes", "Inheritance and super", "Overriding and dynamic method dispatch", "Abstract classes"]),
        ("Unit III · Packages, interfaces and exceptions", ["Packages and access protection", "Interfaces", "try, catch, throw, throws, finally"]),
        ("Unit IV · Strings and multithreading", ["String handling and StringBuffer", "The Java thread model", "Creating threads, isAlive() and join()", "Thread priorities and synchronisation"]),
        ("Unit V · Collections and Swing", ["Collection interfaces and classes", "Iterators and maps", "Swing components and containers", "Event handling", "Swing menus"]),
    ],
    "DMS": [
        ("Unit I · Logic and proofs", ["Laws of logic", "Logical implication", "Rules of inference", "Quantifiers", "Proofs of theorems"]),
        ("Unit II · Relations", ["Properties of relations", "Zero-one matrices and directed graphs", "Equivalence relations and partitions", "Posets and Hasse diagrams", "Lattices"]),
        ("Unit III · Combinatorics", ["Permutations and combinations", "Combinations with repetition", "Binomial coefficients", "Pigeonhole principle", "Inclusion–exclusion", "Derangements", "Rook polynomials"]),
        ("Unit IV · Graph theory", ["Subgraphs, complements, isomorphism", "Euler trails and circuits", "Hamilton paths and cycles", "Planar graphs and Euler's theorem", "Graph colouring"]),
        ("Unit V · Applications of graphs and trees", ["Network flows and cuts", "Ford–Fulkerson algorithm", "Rooted and weighted trees", "Prefix codes", "Timetable scheduling by graph colouring", "Social network analysis", "Assignment problem"]),
    ],
    "DSL": [
        ("Structures", ["Addition of polynomials", "Sparse matrix"]),
        ("Stacks", ["Infix to postfix", "Evaluating postfix expressions"]),
        ("Queues", ["Circular queue"]),
        ("Linked lists", ["Stack using a linked list", "Queue using a linked list", "Doubly linked list"]),
        ("Binary trees", ["Binary search tree traversal", "Threaded binary tree (inorder threading)"]),
        ("Priority queues", ["Max heap"]),
        ("Graphs", ["Depth-first search", "Breadth-first search"]),
        ("Sorting", ["Merge sort"]),
        ("Hashing", ["Open addressing with linear probing"]),
    ],
    "OOPL": [
        ("Basics", ["Primitive data types and operators", "Control statements and arrays", "Classes, objects, static variables"]),
        ("Polymorphism and inheritance", ["Method overloading and overriding", "Dynamic method dispatch, abstract classes", "Inheritance", "Interfaces and packages"]),
        ("Strings and exceptions", ["String handling", "Exception handling"]),
        ("Threads", ["Multithreading", "Synchronising threads"]),
        ("GUI and lambdas", ["Event handling", "Swing programs", "Lambda expressions"]),
    ],
    "UHV": [
        ("Unit I · Value education", ["Need, guidelines, content and process", "Self-exploration and natural acceptance", "Happiness and prosperity"]),
        ("Unit II · Harmony in the human being", ["The self ('I') and the body", "Sukh and suvidha", "Sanyam and swasthya"]),
        ("Unit III · Harmony in family and society", ["Values in relationships", "Trust (vishwas) and respect (samman)", "Comprehensive human goals", "Undivided society, universal order"]),
        ("Unit IV · Harmony in nature and existence", ["The four orders of nature", "Existence as co-existence", "Harmony at all levels"]),
        ("Unit V · Professional ethics", ["Ethical human conduct", "Humanistic education and order", "Competence in professional ethics", "Holistic technologies: case studies"]),
    ],
    "AEC": [
        ("Unit I · Introduction to UNIX", ["UNIX architecture and features", "The file system", "vi editor", "File permissions", "Basic commands"]),
        ("Unit II · Shells and utilities", ["Process and disk utilities", "Networking commands", "Text processing and backup utilities"]),
        ("Unit III · Standard streams", ["Redirection and pipes", "tee and command substitution", "Aliases, variables, environment variables"]),
        ("Unit IV · Filters", ["head, tail, cut, paste, sort", "tr and uniq", "Regular expressions with grep"]),
        ("Unit V · Shell scripts", ["read and command-line arguments", "Exit status, && and ||", "if, test and case", "expr", "while and for loops", "set and shift"]),
    ],
}

P1, P2, P3, P4 = (time(9, 0), time(9, 55)), (time(9, 55), time(10, 50)), (time(11, 5), time(12, 0)), (time(12, 0), time(12, 55))
P5, P6, P7 = (time(13, 45), time(14, 40)), (time(14, 40), time(15, 35)), (time(15, 35), time(16, 30))
MORNING_PAIR = (time(11, 5), time(12, 55))
AFTERNOON = (time(13, 45), time(16, 30))

# weekday, (start, end), title, subject key or None, kind, room, staff override
CLASSES = [
    # Monday
    (0, P1, "UHV", "UHV", "lecture", ROOM, None),
    (0, P2, "OOP", "OOP", "lecture", ROOM, None),
    (0, MORNING_PAIR, "Maths tutorial", "MATHS", "tutorial", ROOM, None),
    (0, AFTERNOON, "Industry talk / training", None, "other", None, None),
    # Tuesday
    (1, P1, "OOP", "OOP", "lecture", ROOM, None),
    (1, P2, "DMS", "DMS", "lecture", ROOM, None),
    (1, P3, "DS", "DS", "lecture", ROOM, None),
    (1, P4, "DD&CO", "DDCO", "lecture", ROOM, None),
    (1, P5, "Maths", "MATHS", "lecture", ROOM, None),
    (1, (time(14, 40), time(16, 30)), "DS lab", "DSL", "lab", "CSE Lab 1", "NSB, JSM, VGS"),
    # Wednesday
    (2, P1, "DMS", "DMS", "lecture", ROOM, None),
    (2, P2, "DS", "DS", "lecture", ROOM, None),
    (2, P3, "Maths", "MATHS", "lecture", ROOM, None),
    (2, P4, "OOP", "OOP", "lecture", ROOM, None),
    (2, (time(13, 45), time(15, 35)), "DD&CO lab", "DDCO", "lab", "CSE Lab 2", "MRC, ASB"),
    (2, P7, "AEC · Unix", "AEC", "lab", "CSE Lab 2", None),
    # Thursday
    (3, P1, "DS", "DS", "lecture", ROOM, None),
    (3, P2, "DD&CO", "DDCO", "lecture", ROOM, None),
    (3, MORNING_PAIR, "OOP lab", "OOPL", "lab", "CSE Lab 1", "MA, US, DN"),
    (3, P5, "Maths", "MATHS", "lecture", ROOM, None),
    (3, (time(14, 40), time(16, 30)), "Industry talk / training", None, "other", None, None),
    # Friday (the 1:45–4:30 MAT31 slot is for lateral-entry students only)
    (4, P1, "DD&CO", "DDCO", "lecture", ROOM, None),
    (4, P2, "UHV", "UHV", "lecture", ROOM, None),
    (4, MORNING_PAIR, "DMS tutorial", "DMS", "tutorial", ROOM, "SS, SCS"),
    # Saturday
    (5, (time(9, 0), time(10, 50)), "Skill Lab-1", "SKILL", "lab", None, None),
    (5, MORNING_PAIR, "Partial delivery", None, "other", None, None),
]

# Study windows after college: weekdays end at 4:30, Saturday at 12:55. Editable in Settings.
AVAILABILITY = AvailabilityIn(
    days=[AvailabilityDayIn(weekday=w, is_available=True, start_time=time(17, 30), end_time=time(21, 30)) for w in range(5)]
    + [
        AvailabilityDayIn(weekday=5, is_available=True, start_time=time(14, 30), end_time=time(18, 30)),
        AvailabilityDayIn(weekday=6, is_available=True, start_time=time(10, 0), end_time=time(14, 0)),
    ],
    session_minutes=50,
    break_minutes=10,
    max_daily_hours=3.5,
)


def load(db, name: str, tz: str = "Asia/Kolkata") -> User:
    reset(db)
    now = datetime.now(timezone.utc)
    user = User(name=name, college=COLLEGE, onboarded_at=now, created_at=now)
    db.add(user)
    db.flush()
    db.add(UserPreferences(user_id=user.id, timezone=tz, week_starts_on=1))
    title, start, end = SEMESTER
    semester = Semester(user_id=user.id, name=title, start_date=start, end_date=end, is_current=True)
    db.add(semester)
    db.flush()
    subjects = {}
    for key, (subject_name, code, color) in SUBJECTS.items():
        subjects[key] = Subject(user_id=user.id, semester_id=semester.id, name=subject_name, code=code, color=color)
        db.add(subjects[key])
    db.flush()
    for weekday, (t0, t1), class_title, key, kind, room, staff in CLASSES:
        db.add(
            ClassSlot(
                user_id=user.id,
                semester_id=semester.id,
                subject_id=subjects[key].id if key else None,
                weekday=weekday,
                start_time=t0,
                end_time=t1,
                title=class_title,
                kind=kind,
                room=room,
                staff=staff or (STAFF.get(key) if key else None),
            )
        )
    for key, units in TOPICS.items():
        for i, (unit, children) in enumerate(units):
            parent = Topic(subject_id=subjects[key].id, name=unit, position=i)
            db.add(parent)
            db.flush()
            for j, child in enumerate(children):
                db.add(Topic(subject_id=subjects[key].id, parent_id=parent.id, name=child, position=j))
    _write_availability(db, user, AVAILABILITY)
    db.commit()
    return user


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--name", default="Sam")
    args = parser.parse_args()
    upgrade_to_head()
    with SessionLocal() as db:
        user = load(db, args.name)
        print(f"Loaded {len(CLASSES)} classes and {len(SUBJECTS)} subjects for {user.name}.")
