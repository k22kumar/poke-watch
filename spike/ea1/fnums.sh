#!/bin/sh
# EA1 spike: the highest F- and D-numbers in docs/ROADMAP.md across every local branch
for b in $(git branch --format='%(refname:short)'); do git show "$b:docs/ROADMAP.md" 2>/dev/null | grep -o 'F1[7-9][0-9]'; done | sort -u | tail -4
for b in $(git branch --format='%(refname:short)'); do git show "$b:docs/ROADMAP.md" 2>/dev/null | grep -o 'D3[0-9]'; done | sort -u
