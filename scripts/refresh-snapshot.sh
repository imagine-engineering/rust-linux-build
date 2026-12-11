#!/usr/bin/env bash
# The caller redirects this entire script's output. Only the validated JSON leaves the runner.
set -euo pipefail
umask 077
public=$(pwd)
previous="$public/site/data/snapshot.json"
out=$1
work=$(mktemp -d "$RUNNER_TEMP/refresh.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
cd "$work"
printf '%s\n' "$PLAN_KEY" > plan.key
printf '%s\n' "$KERNEL_KEY" > kernel.key
unset PLAN_KEY KERNEL_KEY
export GIT_TERMINAL_PROMPT=0
# GitHub's published Ed25519 host key.
echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' > known_hosts
ssh_options="ssh -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$work/known_hosts"
export GIT_SSH_COMMAND="$ssh_options -i $work/plan.key"
git clone --quiet --depth=1 --single-branch --branch "$PLAN_BRANCH" "git@github.com:$PLAN_REPO.git" plan
rm plan.key
tools="$work/plan/scripts/dashboard-refresh"
# Bind executable private tooling to the reviewed Git tree before running it.
test "$(git -C plan rev-parse HEAD:scripts/dashboard-refresh)" = "$VALIDATOR_TREE"
export GIT_SSH_COMMAND="$ssh_options -i $work/kernel.key"
git clone --quiet --depth=256 --filter=blob:none --no-checkout --single-branch \
  --branch "$KERNEL_BRANCH" "git@github.com:$KERNEL_REPO.git" kernel
cd plan
python3 "$tools/materialize.py" "$work/kernel" kernel "$previous"
rm "$work/kernel.key"
unset GIT_SSH_COMMAND
export GIT_NO_LAZY_FETCH=1
python3 -m unittest discover -s "$tools"
# Confirm that the private-field control fails for its intended reason.
if python3 "$tools/refresh.py" --previous "$previous" --reject-probe > "$work/probe.log" 2>&1; then
  exit 1
fi
grep -Fxq 'Refresh rejected privately: Public snapshot contains an unapproved field' "$work/probe.log"
python3 "$tools/refresh.py" --plan "$work/plan" --kernel "$work/kernel" \
  --previous "$previous" --out "$work/candidate.json"
if [[ ! -f "$work/candidate.json" ]]; then cp "$previous" "$work/candidate.json"; fi
cd "$public"
node scripts/check-refresh.mjs "$previous" "$work/candidate.json"
mkdir -p "$out"
cp "$work/candidate.json" "$out/snapshot.json"
