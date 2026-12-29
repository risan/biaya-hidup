#!/bin/sh
# Runs biaya-hidup-wages against a repository in a temporary folder, with a program that only copies a file.
set -eu

script="$(cd "$(dirname "$0")/.." && pwd)/biaya-hidup-wages"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"

export GIT_CONFIG_GLOBAL=/dev/null GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@test.invalid
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@test.invalid

cat > fetch <<EOF
#!/bin/sh
case "\$1" in
  wages) [ ! -f "$work/down" ] && cp "$work/new" "\$2/list.json" ;;
  fuel) [ ! -f "$work/fuel-down" ] && cp "$work/new-fuel" "\$2" ;;
  lpg) [ ! -f "$work/lpg-down" ] && cp "$work/new-lpg" "\$2" ;;
  food) echo "\$3 \$4" > "\$2/com_1.json" ;;
esac
EOF
# Not a Monday, unless a test changes it.
cat > date <<EOF
#!/bin/sh
case "\$1" in
  +%u) cat "$work/weekday" ;;
  +%F) cat "$work/today" ;;
  +%H) cat "$work/hour" ;;
  -d) $(command -v date) "\$@" ;;
esac
EOF
echo 3 > weekday
echo 12 > hour
echo 2026-01-07 > today
echo 10000 > new-fuel
echo 107000 > new-lpg
PATH="$work:$PATH"
sed "s#/srv/biaya-hidup/repo#$work/repo#; s#/usr/local/bin/biaya-hidup-fetch#$work/fetch#; s#sleep .*#sleep 0#" "$script" > run
chmod +x fetch run date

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

# The fuel prices on the remote, and the day when they were checked.
fuel() {
  echo "$(git -C remote.git show main:data/fuel/source/prices.json) $(git -C remote.git show main:data/fuel/source/checked.txt)"
}

lpg() {
  echo "$(git -C remote.git show main:data/lpg/source/page.json) $(git -C remote.git show main:data/lpg/source/checked.txt)"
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
# As in a container from before the fuel prices.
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

change data/lpg/source/other.json other
rm repo/data/lpg/source/*
touch lpg-down
echo 15000 > new-fuel
expect 'a file that is only on GitHub stays there' 1 four 11
[ "$(lpg)" = '107000 2026-01-07' ]
[ "$(git -C remote.git show main:data/lpg/source/other.json)" = other ]
rm lpg-down

echo 16000 > new-fuel
echo 2026-01-08 > today
expect 'new fuel prices are pushed' 0 four 12
[ "$(fuel)" = '16000 2026-01-08' ]

echo 2026-01-09 > today
expect 'the date alone is not pushed on other days' 0 four 12

echo 1 > weekday
echo 2026-01-12 > today
expect 'on Monday the date is pushed' 0 four 13
[ "$(fuel)" = '16000 2026-01-12' ]
[ "$(lpg)" = '107000 2026-01-12' ]

touch fuel-down
echo five > new
echo 2026-01-19 > today
expect 'the wages arrive while Pertamina is down' 1 five 14
[ "$(fuel)" = '16000 2026-01-12' ]

rm fuel-down
touch down
echo 17000 > new-fuel
echo 2026-01-26 > today
expect 'the fuel prices arrive while the ministry is down' 1 five 15
[ "$(fuel)" = '17000 2026-01-26' ]

rm down
touch fuel-down
echo 108000 > new-lpg
echo 3 > weekday
echo 2026-01-28 > today
expect 'the LPG prices arrive while the fuel prices are down' 1 five 16
[ "$(lpg)" = '108000 2026-01-28' ]
[ "$(fuel)" = '17000 2026-01-26' ]

rm fuel-down
touch lpg-down
echo 18000 > new-fuel
echo 2026-01-29 > today
expect 'the fuel prices arrive while the LPG prices are down' 1 five 17
[ "$(fuel)" = '18000 2026-01-29' ]
[ "$(lpg)" = '108000 2026-01-28' ]

rm lpg-down
change data/retail/saved.txt 2026-01-28
expect 'at noon there are no food prices yet' 0 five 18
[ -z "$(git -C remote.git ls-tree main data/retail/source)" ]

food() {
  git -C remote.git show main:data/retail/source/com_1.json
}

echo 18 > hour
expect 'the food prices arrive in the evening' 0 five 19
[ "$(food)" = '2026-01-14 2026-01-29' ]

echo 2026-02-20 > today
expect 'after some days without a run here or on GitHub, no day is missing' 0 five 20
[ "$(food)" = '2026-01-14 2026-02-20' ]

change data/retail/saved.txt 2026-02-20
echo 2026-02-21 > today
expect 'the next day starts later again' 0 five 22
[ "$(food)" = '2026-02-06 2026-02-21' ]
