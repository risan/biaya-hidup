# Home fetcher

The data site of the Ministry of Manpower, the price lists of Pertamina and the food prices of Bank Indonesia do not
answer GitHub's runners, but they do answer a home connection. This program saves the ministry's list and its Excel files
in `data/wages/files`, the answers of Pertamina in `data/fuel/source` and `data/lpg/source`, and those of Bank Indonesia
in `data/retail/source`. The workflows `wages.yml`, `fuel.yml`, `lpg.yml` and `update.yml` start when they arrive, check
the numbers and update the site.

It is one static file of 1.7 MB and needs a few MB of memory for about two minutes a day. It opens only addresses of the
ministry, of Pertamina and of Bank Indonesia, and pushes nothing when they have nothing new. Every Monday it also pushes the date, so that
`fuel.yml` and `lpg.yml` can see that it still runs.

## Build

Needs rustup, and [Zig](https://ziglang.org) as C compiler for the encryption library.

```sh
cargo test && tests/push.sh
cargo build --release --target x86_64-unknown-linux-musl
```

## Install in the Alpine container

Copy the program and `biaya-hidup-wages` to the container. Then, as root:

```sh
apk add git openssh-client-default openssh-keygen
install -m 755 biaya-hidup-fetch biaya-hidup-wages /usr/local/bin/
adduser -S -D -h /srv/biaya-hidup -s /sbin/nologin biaya-hidup
install -d -m 700 -o biaya-hidup /srv/biaya-hidup /srv/biaya-hidup/.ssh
install -d -o biaya-hidup /var/log/biaya-hidup
su -s /bin/sh biaya-hidup
```

As that user. The line for `known_hosts` is GitHub's
[published key](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints).

```sh
cd /srv/biaya-hidup
echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' > .ssh/known_hosts
ssh-keygen -q -t ed25519 -N '' -C biaya-hidup-home -f .ssh/id_ed25519
cat .ssh/id_ed25519.pub
```

Add the printed line to the repository as a deploy key that can write. Then, still as that user:

```sh
git clone --depth 1 --filter=blob:none --sparse git@github.com:risan/biaya-hidup.git repo
cd repo
git sparse-checkout set data/wages/files data/fuel/source data/lpg/source data/retail/source
git config user.name 'biaya-hidup home'
git config user.email 'home@biaya-hidup.invalid'
/usr/local/bin/biaya-hidup-wages
```

Last, as root, start it every day at 12:10 and at 18:10, and keep the log small. Bank Indonesia has the prices of the day
after 13:00, so only the second run asks for them:

```sh
echo '10 12,18 * * * /usr/local/bin/biaya-hidup-wages >> /var/log/biaya-hidup/wages.log 2>&1' | crontab -u biaya-hidup -
printf '/var/log/biaya-hidup/*.log {\n\tmonthly\n\trotate 3\n\tcompress\n\tmissingok\n\tnotifempty\n}\n' > /etc/logrotate.d/biaya-hidup
```

## Update

Install both files again, together: the script and the program must fit. The clone stays as it is. Set
the schedule again when the one above has changed.
Then run the script once as that user, and check that it says `Pushed` or nothing after the three lines of the program.

```sh
install -m 755 biaya-hidup-fetch biaya-hidup-wages /usr/local/bin/
su -s /bin/sh biaya-hidup -c /usr/local/bin/biaya-hidup-wages
```
