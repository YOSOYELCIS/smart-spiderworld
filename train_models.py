### Former file for random forest and logistic regression.

# """Train demo models in Python and bundle them with the local browser game."""

# from collections import Counter, deque
# import json
# from math import exp
# from pathlib import Path
# from random import Random

# import numpy as np
# from sklearn.ensemble import RandomForestClassifier
# from sklearn.linear_model import LogisticRegression
# from sklearn.metrics import brier_score_loss
# from sklearn.model_selection import GroupShuffleSplit

# ROOT = Path(__file__).resolve().parent
# SKILLS = ('movement', 'loops', 'procedures')
# FAILURES = ('collision', 'beacons', 'dock', 'skill', 'limit')
# CURRICULUM = json.loads((ROOT / 'src' / 'curriculum.json').read_text(encoding='utf-8'))
# PFA_COLUMNS = 10
# TIME_SHARE = 0.05
# MISSING_TIME = -1


# def feature_row(skill, tier, steps, size, counts, recent, failure, gains):
#     tags = [int(name == skill) for name in SKILLS]
#     successes, failures = counts
#     return [
#         *tags, *(tag * min(successes, 12) for tag in tags),
#         *(tag * min(failures, 12) for tag in tags), tier, steps, size,
#         len(recent), sum(not found for found, _ in recent) / max(1, len(recent)),
#         sum(found for found, _ in list(recent)[-2:]),
#         *(int(failure == name) for name in FAILURES),
#         sum(gains) / max(1, len(gains)), len(gains),
#         sum(seconds for _, seconds in recent) / max(1, len(recent)) / 120 if recent else MISSING_TIME,
#     ]


# def session_stage(active_seconds, completed):
#     return next(stage for stage in reversed(CURRICULUM['stages'])
#                 if active_seconds >= stage['minutes'] * 60 and completed >= stage['solves'])


# def focus_skill(completed, last_assigned, active_seconds):
#     unlocked = []
#     for skill in SKILLS:
#         gate = CURRICULUM['unlocks'].get(skill)
#         if gate is None or (active_seconds >= gate['minutes'] * 60 and completed[gate['prerequisite']] >= gate['solves']):
#             unlocked.append(skill)
#     return next((skill for skill in reversed(unlocked) if skill != 'movement' and completed[skill] < 4),
#                 min(unlocked, key=last_assigned.get))


# def simulated_candidate(rng, skill, stage, previous_tier, solved):
#     minimum = int(stage['maxTier'] == 2 and solved >= 3)
#     if previous_tier is None:
#         tier = 0
#     else:
#         eligible = [value for value in range(minimum, stage['maxTier'] + 1) if abs(value - previous_tier) <= 1]
#         # Later stages sample tougher variants more often among eligible candidates.
#         weights = [1 + value * (stage['size'] - 5) / 2 for value in eligible]
#         tier = rng.choices(eligible, weights)[0]
#     _, variants = next(entry for entry in reversed(CURRICULUM['routes'][skill][tier]) if stage['size'] >= entry[0])
#     repeats, motif = rng.choice(variants)
#     return tier, len(motif) * repeats


# def simulate():
#     rng = Random(127)
#     for learner in range(320):
#         ability = dict(zip(SKILLS, (rng.gauss(mean, 0.85) for mean in (0.65, 0.30, 0.05))))
#         pace = rng.uniform(31, 65)
#         counts = {skill: [0, 0] for skill in SKILLS}
#         completed = dict.fromkeys(SKILLS, 0)
#         last_assigned = dict.fromkeys(SKILLS, -1)
#         last_tier = dict.fromkeys(SKILLS, None)
#         recent = deque(maxlen=5)
#         failure = dict.fromkeys(SKILLS, None)
#         gains = {skill: deque(maxlen=3) for skill in SKILLS}
#         active_seconds = 0
#         budget = rng.triangular(23, 67, 43) * 60
#         index = 0
#         while active_seconds < budget:
#             stage = session_stage(active_seconds, sum(completed.values()))
#             skill = focus_skill(completed, last_assigned, active_seconds)
#             tier, steps = simulated_candidate(rng, skill, stage, last_tier[skill], completed[skill])
#             size = stage['size']
#             features = feature_row(skill, tier, steps, size, counts[skill], recent, failure[skill], gains[skill])
#             successes, misses = counts[skill]
#             recent_failures = sum(not success for success, _ in recent) / max(1, len(recent))
#             retry_gain = sum(gains[skill]) / max(1, len(gains[skill]))
#             score = 1.05 + ability[skill] - 0.5 * tier - 0.033 * steps - 0.08 * (size - 5)
#             score += 0.18 * min(successes, 12) - 0.09 * min(misses, 12)
#             score += 0.75 * retry_gain - 0.31 * recent_failures
#             if failure[skill] == 'skill' and tier > 0:
#                 score -= 0.34
#             first_solved = rng.random() < 1 / (1 + exp(-score))
#             yield learner, features, int(first_solved)
#             last_tier[skill], last_assigned[skill] = tier, index
#             index += 1
#             counts[skill][int(not first_solved)] += 1
#             seconds = min(120, max(17, round(pace + 5 * tier + 2 * (size - 5) + rng.gauss(0, 13))))
#             recent.append((first_solved, seconds))
#             active_seconds += seconds + rng.randrange(4, 13)
#             solved = first_solved
#             if not first_solved:
#                 failure[skill] = rng.choices(FAILURES, (4, 3, 2, SKILLS.index(skill) * 2, 0.4))[0]
#                 if rng.random() < 0.68:
#                     solved = rng.random() < 0.61
#                     initial = rng.choice((0.0, 0.25, 0.5, 0.75))
#                     finish = 1.0 if solved else min(0.85, max(0, initial + rng.uniform(-0.4, 0.4)))
#                     gains[skill].append(finish - initial)
#                     retry_seconds = max(13, round(seconds * rng.uniform(0.42, 0.85)))
#                     recent.append((solved, retry_seconds))
#                     active_seconds += retry_seconds
#             completed[skill] += solved


# def forest_probability(forest, rows):
#     masked = rows.copy()
#     masked[:, -1] = MISSING_TIME
#     return forest.predict_proba(masked)[:, 1] * (1 - TIME_SHARE) + forest.predict_proba(rows)[:, 1] * TIME_SHARE


# def export_tree(tree):
#     nodes = tree.tree_
#     return [[int(nodes.feature[i]), float(nodes.threshold[i]), int(nodes.children_left[i]), int(nodes.children_right[i]),
#              float(nodes.value[i, 0, 1] / nodes.value[i, 0].sum()) if nodes.children_left[i] < 0 else 0.0]
#             for i in range(nodes.node_count)]


# def train():
#     groups, rows, labels = map(np.asarray, zip(*simulate()))
#     train_val, test = next(GroupShuffleSplit(test_size=0.2, n_splits=1, random_state=37).split(rows, groups=groups))
#     split = GroupShuffleSplit(test_size=0.25, n_splits=1, random_state=58)
#     train_index, val_index = next(split.split(rows[train_val], groups=groups[train_val]))
#     train, val = train_val[train_index], train_val[val_index]
#     regression = LogisticRegression(max_iter=400).fit(rows[train, :PFA_COLUMNS], labels[train])
#     forest = RandomForestClassifier(n_estimators=48, max_depth=6, min_samples_leaf=20, random_state=83)
#     without_time = rows[train].copy()
#     without_time[:, -1] = MISSING_TIME
#     forest.fit(np.concatenate((rows[train], without_time)), np.tile(labels[train], 2))
#     pfa_val = regression.predict_proba(rows[val, :PFA_COLUMNS])[:, 1]
#     forest_val = forest_probability(forest, rows[val])
#     weight = min((0.5, 0.75, 0.25), key=lambda w: brier_score_loss(labels[val], w * pfa_val + (1 - w) * forest_val))
#     pfa_test = regression.predict_proba(rows[test, :PFA_COLUMNS])[:, 1]
#     forest_test = forest_probability(forest, rows[test])
#     predictions = {'pfa': pfa_test, 'forest': forest_test, 'blend': weight * pfa_test + (1 - weight) * forest_test}
#     metrics = {name: round(float(brier_score_loss(labels[test], p)), 4) for name, p in predictions.items()}
#     return {
#         'source': 'synthetic', 'skills': SKILLS, 'failures': FAILURES, 'curriculum': CURRICULUM,
#         'trainingByGrid': dict(sorted(Counter(rows[train, 11].astype(int).tolist()).items())),
#         'intercept': float(regression.intercept_[0]), 'coefficients': regression.coef_[0].tolist(),
#         'trees': [export_tree(tree) for tree in forest.estimators_], 'pfaWeight': weight,
#         'timeShare': TIME_SHARE, 'missingTime': MISSING_TIME, 'brier': metrics,
#         'testRuns': len(test), 'testProfiles': len(set(groups[test])),
#     }


# def build():
#     data = train()
#     src = ROOT / 'src'
#     html = (src / 'index.template.html').read_text(encoding='utf-8')
#     script = '\n'.join((
#         'const MODEL = ' + json.dumps(data, separators=(',', ':')) + ';',
#         (src / 'game.js').read_text(encoding='utf-8'),
#         (src / 'app.js').read_text(encoding='utf-8'),
#     ))
#     html = html.replace('/* STYLES */', (src / 'styles.css').read_text(encoding='utf-8'))
#     html = html.replace('/* SCRIPTS */', script)
#     (ROOT / 'index.html').write_text(html, encoding='utf-8')
#     print(f'index.html built with {data["testRuns"]} held-out synthetic first runs. Brier {data["brier"]}')
#     print(f'Synthetic training rows by grid size {data["trainingByGrid"]}')


# if __name__ == '__main__':
#     build()
