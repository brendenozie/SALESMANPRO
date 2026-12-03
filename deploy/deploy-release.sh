#!/usr/bin/env bash
# ==============================================================================
# SalesmanPro Zero-Downtime Atomic Release & Rollback Script
# Path: deploy/deploy-release.sh
#
# PURPOSE:
# Deploys a pre-compiled, verified Next.js standalone artifact with zero build
# work on the production server. Executes atomic symlink switching, process
# reload, health-check verification, and automated rollback upon failure.
# ==============================================================================

set -euo pipefail

BASE_DIR="/var/www/salesmanpro"
RELEASES_DIR="${BASE_DIR}/releases"
ARCHIVES_DIR="${RELEASES_DIR}/archives"
SHARED_DIR="${BASE_DIR}/shared"
CURRENT_LINK="${BASE_DIR}/current"
KEEP_RELEASES=5

RELEASE_ID="${1:-}"
if [ -z "${RELEASE_ID}" ]; then
  echo "❌ Error: RELEASE_ID argument missing. Usage: ./deploy-release.sh <release_id>"
  exit 1
fi

ARCHIVE_FILE="${ARCHIVES_DIR}/release-${RELEASE_ID}.tar.gz"
TARGET_DIR="${RELEASES_DIR}/${RELEASE_ID}"

echo "======================================================================"
echo "🚀 Initiating Atomic Release Deployment: ${RELEASE_ID}"
echo "======================================================================"

# 1. Ensure directory hierarchy exists
mkdir -p "${RELEASES_DIR}" "${ARCHIVES_DIR}" "${SHARED_DIR}" "${SHARED_DIR}/uploads" "${SHARED_DIR}/download-desktop" "${SHARED_DIR}/storage/pdf-editor"

# 2. Migrate legacy in-place configuration if shared/.env does not exist yet
if [ ! -f "${SHARED_DIR}/.env" ]; then
  for candidate in "${BASE_DIR}/.env" "${BASE_DIR}/current/.env" "${BASE_DIR}/.env.production"; do
    if [ -f "${candidate}" ] && [ ! -L "${candidate}" ]; then
      echo "📋 Migrating existing production .env from ${candidate} to ${SHARED_DIR}/.env..."
      cp "${candidate}" "${SHARED_DIR}/.env"
      break
    fi
  done
fi

# 3. Verify release archive exists
if [ ! -f "${ARCHIVE_FILE}" ]; then
  echo "❌ Error: Archive file not found at ${ARCHIVE_FILE}"
  exit 1
fi

# 4. Extract release artifact into isolated directory
echo "📦 Extracting release artifact to ${TARGET_DIR}..."
rm -rf "${TARGET_DIR}"
mkdir -p "${TARGET_DIR}"
tar -xzf "${ARCHIVE_FILE}" -C "${TARGET_DIR}"

# 5. Link shared persistent assets (.env and uploads)
echo "🔗 Linking persistent shared resources..."
if [ -f "${SHARED_DIR}/.env" ]; then
  ln -sfn "${SHARED_DIR}/.env" "${TARGET_DIR}/.env"
  echo "✅ Linked ${SHARED_DIR}/.env -> ${TARGET_DIR}/.env"
else
  echo "⚠️ Warning: No ${SHARED_DIR}/.env found. Ensure environment variables are configured."
fi

mkdir -p "${TARGET_DIR}/public"
ln -sfn "${SHARED_DIR}/uploads" "${TARGET_DIR}/public/uploads"
rm -rf "${TARGET_DIR}/public/download-desktop"
ln -sfn "${SHARED_DIR}/download-desktop" "${TARGET_DIR}/public/download-desktop"

# Persist PDF editor projects across releases (seed bundled docs + rescue any PDFs from older releases)
if [ -d "${TARGET_DIR}/storage/pdf-editor" ] && [ ! -L "${TARGET_DIR}/storage/pdf-editor" ]; then
  cp -rn "${TARGET_DIR}/storage/pdf-editor/." "${SHARED_DIR}/storage/pdf-editor/" 2>/dev/null || true
fi
for old_pdf_dir in "${RELEASES_DIR}"/*/storage/pdf-editor; do
  if [ -d "${old_pdf_dir}" ] && [ ! -L "${old_pdf_dir}" ] && [ "${old_pdf_dir}" != "${TARGET_DIR}/storage/pdf-editor" ]; then
    cp -rn "${old_pdf_dir}/." "${SHARED_DIR}/storage/pdf-editor/" 2>/dev/null || true
  fi
done
mkdir -p "${TARGET_DIR}/storage"
rm -rf "${TARGET_DIR}/storage/pdf-editor"
ln -sfn "${SHARED_DIR}/storage/pdf-editor" "${TARGET_DIR}/storage/pdf-editor"
echo "✅ Linked ${SHARED_DIR}/storage/pdf-editor -> ${TARGET_DIR}/storage/pdf-editor"

# 6. Capture previous release target for instant rollback capability
PREVIOUS_RELEASE=""
if [ -L "${CURRENT_LINK}" ]; then
  PREVIOUS_RELEASE="$(readlink -f "${CURRENT_LINK}" || true)"
fi

# 7. Atomic Symlink Switch
echo "🔄 Atomically switching active release symlink..."
ln -sfn "${TARGET_DIR}" "${BASE_DIR}/current_tmp"
mv -Tf "${BASE_DIR}/current_tmp" "${CURRENT_LINK}"

# 8. Reload PM2 with zero downtime
echo "🔁 Reloading PM2 processes..."
cd "${CURRENT_LINK}"
export NODE_ENV="production"

# If salesmanpro is currently running in fork mode, delete it once so it cleanly transitions to cluster mode
if pm2 describe salesmanpro 2>/dev/null | grep -qi "fork_mode"; then
  echo "🔄 Migrating salesmanpro from fork mode to zero-downtime cluster mode..."
  pm2 delete salesmanpro || true
fi

# Retire legacy individual lightweight worker processes now consolidated into core-workers
for retired_app in ssl-worker observability-worker cron-worker email-worker outreach-worker notification-worker analytics-worker; do
  if pm2 describe "${retired_app}" >/dev/null 2>&1; then
    echo "🧹 Removing retired lightweight worker ${retired_app} (consolidated into core-workers)..."
    pm2 delete "${retired_app}" || true
  fi
done

# Clean up duplicate PM2 instances for single-instance background worker processes
for app_name in core-workers whatsapp-worker ai-job-worker backup-worker ai-workforce-worker mascot-task-worker video-transcode-worker; do
  COUNT=$(pm2 jlist 2>/dev/null | grep -o "\"name\":\"${app_name}\"" | wc -l || echo "0")
  if [ "${COUNT}" -gt 1 ]; then
    echo "⚠️ Detected ${COUNT} duplicate instances for ${app_name}, resetting..."
    pm2 delete "${app_name}" || true
  fi
done

# Reload the primary salesmanpro web cluster instances first
echo "🔄 Reloading salesmanpro cluster instances from active release..."
pm2 reload "${CURRENT_LINK}/ecosystem.config.js" --only salesmanpro --update-env || \
pm2 startOrReload "${CURRENT_LINK}/ecosystem.config.js" --only salesmanpro --update-env

# Verify all cluster instances transitioned cleanly
# If any instance failed to reload or is non-operational, force a clean restart
INCONSISTENT_CLUSTER=$(pm2 jlist 2>/dev/null | node -e '
  try {
    const list = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const instances = list.filter(p => p.name === "salesmanpro");
    if (instances.length === 0 || instances.some(p => p.pm2_env.status !== "online")) {
      console.log("yes");
    } else {
      console.log("no");
    }
  } catch (e) {
    console.log("no");
  }
' 2>/dev/null || echo "no")

if [ "${INCONSISTENT_CLUSTER}" = "yes" ]; then
  echo "⚠️ Warning: Detected inconsistent cluster state. Performing forced restart of salesmanpro..."
  pm2 restart salesmanpro --update-env
fi

# Reload background workers one by one to avoid CPU and memory spikes during release switch
echo "🔄 Reloading background worker processes..."
for app_name in core-workers whatsapp-worker ai-job-worker backup-worker ai-workforce-worker mascot-task-worker video-transcode-worker; do
  pm2 startOrReload "${CURRENT_LINK}/ecosystem.config.js" --only "${app_name}" --update-env 2>/dev/null || true
done

pm2 save

# 9. Automated Health Check Verification
echo "🩺 Verifying application health..."
HEALTH_URL="http://127.0.0.1:3000/api/health?type=liveness"
MAX_RETRIES=12
RETRY_DELAY=3
HEALTH_PASSED=false

for i in $(seq 1 ${MAX_RETRIES}); do
  echo "Probe ${i}/${MAX_RETRIES} -> ${HEALTH_URL}"
  HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "${HEALTH_URL}" || echo "000")

  if [ "${HTTP_STATUS}" -eq 200 ]; then
    HEALTH_PASSED=true
    echo "✅ Health check PASSED (HTTP 200 OK)."
    break
  fi

  RESPONSE_BODY=$(curl -s "${HEALTH_URL}" 2>/dev/null | head -c 200 || echo "")
  echo "⏳ Status: ${HTTP_STATUS}. Response: ${RESPONSE_BODY}. Waiting ${RETRY_DELAY}s before next probe..."
  sleep ${RETRY_DELAY}
done

# 10. Rollback if health check failed
if [ "${HEALTH_PASSED}" != "true" ]; then
  echo "🚨 CRITICAL: Health check FAILED after ${MAX_RETRIES} attempts!"
  echo "📋 Diagnostics: Dumping salesmanpro application logs..."
  pm2 logs salesmanpro --lines 40 --nostream || true
  echo "📋 Diagnostics: Dumping general PM2 logs..."
  pm2 logs --lines 40 --nostream || true

  if [ -n "${PREVIOUS_RELEASE}" ] && [ -d "${PREVIOUS_RELEASE}" ]; then
    echo "⏪ Executing INSTANT ROLLBACK to previous release: ${PREVIOUS_RELEASE}..."
    ln -sfn "${PREVIOUS_RELEASE}" "${BASE_DIR}/current_tmp"
    mv -Tf "${BASE_DIR}/current_tmp" "${CURRENT_LINK}"
    cd "${CURRENT_LINK}"
    pm2 startOrReload "${CURRENT_LINK}/ecosystem.config.js" --update-env || pm2 restart "${CURRENT_LINK}/ecosystem.config.js" --update-env
    pm2 save
    echo "✅ Rollback completed. Live service restored to previous release."
  else
    echo "⚠️ Warning: No previous release found to roll back to."
  fi

  exit 1
fi

# 11. Release Cleanup (keep last N releases and last 3 release archives)
echo "🧹 Pruning old releases (retaining last ${KEEP_RELEASES})..."
cd "${RELEASES_DIR}"
ls -dt */ 2>/dev/null | grep -v "archives" | tail -n +$((KEEP_RELEASES + 1)) | xargs -r rm -rf

echo "🧹 Pruning old release archives (retaining last 3)..."
if [ -d "${ARCHIVES_DIR}" ]; then
  cd "${ARCHIVES_DIR}"
  ls -t release-*.tar.gz 2>/dev/null | tail -n +4 | xargs -r rm -f
fi

echo "🎉 Release ${RELEASE_ID} deployed and verified successfully!"
