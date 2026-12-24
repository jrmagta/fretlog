# Releases and deployment

`podman-compose up` runs development servers. Use it to test a branch. A stable deployment runs a released image, managed by systemd.

## Release a version

Once `main` is tested and stable, tag it:

```bash
git switch main && git pull
git tag v1.0.0
git push origin v1.0.0
```

The Release workflow runs CI, publishes `ghcr.io/jrmagta/fretlog:1.0.0` and creates a GitHub release. If a check fails, nothing is published.

GitHub makes a new package private. After the first release, either make it public in the package settings or run `podman login ghcr.io` on the server.

To test the production image before tagging, build it with `podman build -t localhost/fretlog:test .`.

## Install on a server

You need Podman 5 or later and systemd. Run everything as your own user, not root, from a clone of this repository.

1. Let your services run while you're logged out:

    ```bash
    loginctl enable-linger
    ```

2. Create the database password:

    ```bash
    head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n' | podman secret create fretlog-db-password -
    ```

3. Copy the units:

    ```bash
    mkdir -p ~/.config/containers/systemd ~/.config/systemd/user
    cp deploy/quadlet/*.{network,volume,container} ~/.config/containers/systemd/
    cp deploy/quadlet/fretlog-backup.* ~/.config/systemd/user/
    ```

4. Set the version in `~/.config/containers/systemd/fretlog.container`, and `BACKUP_DIR` in `~/.config/systemd/user/fretlog-backup.service`.

5. Start it:

    ```bash
    systemctl --user daemon-reload
    systemctl --user start fretlog.service
    systemctl --user enable --now fretlog-backup.timer
    curl http://127.0.0.1:3001/api/health
    ```

Fretlog has no login, so it listens only on the server itself. To reach it from your tailnet over HTTPS, choose a port that `tailscale serve status` doesn't list:

```bash
sudo tailscale serve --bg --https=8444 3001
```

## Upgrade or roll back

Take a backup, change the version in `fretlog.container`, then restart:

```bash
systemctl --user start fretlog-backup.service
systemctl --user daemon-reload
systemctl --user restart fretlog.service
```

Rolling back is the same with the older version. Database changes aren't undone, so check the release notes first.

## Back up and restore

The timer writes `fretlog.dump` to `BACKUP_DIR` every night at 01:30, replacing the previous one. Point `BACKUP_DIR` at a folder that your file backup covers. Don't copy the database volume while Postgres is running: the copy may be unusable.

To restore, which replaces the current data:

```bash
systemctl --user stop fretlog.service
podman exec -i fretlog-db pg_restore -U fretlog -d fretlog --clean --if-exists < fretlog.dump
systemctl --user start fretlog.service
```
