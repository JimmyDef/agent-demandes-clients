#!/bin/sh
# Premier lancement : n8n doit avoir démarré une fois avant d'accepter des accès et un flux.
set -e
if [ ! -f "$HOME/.n8n/essai-pret" ]; then
  n8n start > /tmp/premier-lancement.log 2>&1 &
  premier=$!
  until wget -qO /dev/null http://127.0.0.1:5678/healthz/readiness 2>/dev/null; do sleep 1; done
  n8n import:credentials --input=/essai/acces-essai.json
  n8n import:workflow --input=/essai/demandes-clients.json
  n8n publish:workflow --id=demandesClients1
  kill "$premier"
  wait "$premier" || true
  # En dernier : sinon Docker croit l'essai prêt alors que n8n est en train de redémarrer.
  touch "$HOME/.n8n/essai-pret"
fi
exec n8n start
