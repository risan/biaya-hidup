#!/bin/sh
# Runs biaya-hidup-wages against a repository in a temporary folder, with a program that only copies a file.
set -eu

script="$(cd "$(dirname "$0")/.." && pwd)/biaya-hidup-wages"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"

export GIT_CONFIG_GLOBAL=/dev/null GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@test.invalid
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@test.invalid

printf '#!/bin/sh\n[ ! -f "%s/down" ] && cp "%s/new" "$1/list.json"\n' "$work" "$work" > fetch
sed "s#/srv/biaya-hidup/repo#$work/repo#; s#/usr/local/bin/biaya-hidup-fetch#$work/fetch#; s#sleep .*#sleep 0#" "$script" > run
chmod +x fetch run

git init --quiet --bare -b main remote.git
git -C remote.git config uploadpack.allowFilter true
git clone --quiet remote.git other 2> /dev/null

# A change by somebody else: change <file> <text>
change() {
  git -C other pull --quiet origin main 2> /dev/null || true
  mkdir -p "other/$(dirname "$1")"
  echo "$2" > "other/$1"
  git -C other add .
  git -C other commit --quiet -m "$1"
  git -C other push --quiet origin HEAD:main
}

# expect <what happened> <exit status> <list on the remote> <commits on the remote>
expect() {
  result=0
  ./run > log 2>&1 || result=$?
  got="$result $(git -C remote.git show main:data/wages/files/list.json) $(git -C remote.git rev-list --count main)"

  if [ "$got" != "$2 $3 $4" ]; then
    echo "FAIL $1: $got, not $2 $3 $4"
    cat log
    exit 1
  fi

  echo "ok $1"
}

change src/page.js 1
change README.md 1
git clone --quiet --depth 1 --filter=blob:none --sparse "file://$work/remote.git" repo
git -C repo sparse-checkout set data/wages/files

echo one > new
expect 'the first files are pushed' 0 one 3
expect 'the same files are not' 0 one 3

touch down
expect 'a failed download changes nothing' 1 one 3
rm down

change src/page.js 2
change README.md 2
echo two > new
expect 'others changed the site' 0 two 6
[ "$(git -C remote.git show main:src/page.js main:README.md | tr -d '\n')" = 22 ]

echo three > new
printf '#!/bin/sh\nexit 1\n' > remote.git/hooks/pre-receive
chmod +x remote.git/hooks/pre-receive
expect 'GitHub refuses the push' 1 two 6
rm remote.git/hooks/pre-receive
touch down
expect 'the next day pushes, also when the ministry is down' 1 three 7
rm down

change data/wages/files/list.json other
echo four > new
expect 'somebody else changed the same file' 0 four 9
