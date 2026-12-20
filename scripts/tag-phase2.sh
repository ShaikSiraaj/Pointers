#!/usr/bin/env sh
# Run at the end of the hackathon to create and push the required tag.
git add -A && git commit -m "Phase-2 final: evaluation, spike detector, rate limit, voice cues, onboarding tour" || true
git tag -f phase2-final
git push origin HEAD --tags --force
