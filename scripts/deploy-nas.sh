#!/bin/bash
# Copy the source and boundary files to the NAS, then build and start there (docs/nas-deploy.md).
# NAS_HOST, NAS_SSH_PORT, NAS_USER, NAS_DIR come from the shell or .env.local.
# `--check` only reads: CPU, Docker and free space of the NAS.
set -euo pipefail
cd "$(dirname "$0")/.."

read_env() {
	[[ -f .env.local ]] && sed -n "s/^$1=//p" .env.local | tail -n 1 | tr -d "\"'\r"
	return 0
}

NAS_HOST=${NAS_HOST:-$(read_env NAS_HOST)}
NAS_SSH_PORT=${NAS_SSH_PORT:-$(read_env NAS_SSH_PORT)}
NAS_USER=${NAS_USER:-$(read_env NAS_USER)}
NAS_DIR=${NAS_DIR:-$(read_env NAS_DIR)}
: "${NAS_HOST:?set NAS_HOST}" "${NAS_DIR:?set NAS_DIR}"

TARGET="${NAS_USER:+$NAS_USER@}$NAS_HOST"
SSH=(ssh -p "${NAS_SSH_PORT:-22}")
# Synology keeps docker in /usr/local/bin, which a remote command may not search.
REMOTE_PATH='PATH="$PATH:/usr/local/bin";'

if [[ "${1:-}" == "--check" ]]; then
	"${SSH[@]}" "$TARGET" "$REMOTE_PATH uname -m; ls -l /var/run/docker.sock; docker compose version; df -h '$(dirname "$NAS_DIR")'"
	exit
fi

# tar over SSH: Synology refuses rsync unless its rsync service is on. Nothing is deleted on the
# NAS, so env files made there stay. .env* never leaves this machine.
upload() {
	COPYFILE_DISABLE=1 tar --no-xattrs -czf - "$@" |
		"${SSH[@]}" "$TARGET" "mkdir -p '$NAS_DIR' && tar -xzf - -C '$NAS_DIR'"
}

upload --exclude='.env*' --exclude='node_modules' --exclude='.git' --exclude='.claude' \
	--exclude='^./dist' --exclude='^./dist-lib' --exclude='^./logs' --exclude='^./data-out' \
	--exclude='^./data/nces-raw' .
upload data-out/boundaries/out

# The Docker socket of Synology is root only: -t lets sudo ask for the password.
"${SSH[@]}" -t "$TARGET" \
	"cd '$NAS_DIR' && mkdir -p logs && sudo /usr/local/bin/docker compose -f docker-compose.nas.yml --env-file .env.production up -d --build --remove-orphans"
