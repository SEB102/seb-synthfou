# SEB-SYNTHFOU

Contrôleur à mains nues (ou à la tête) devant la caméra : 10 boutons (boucles à 125 BPM), 9 faders d'effets, 1 fader de volume, un clavier « laser » avec gammes.

## Lancer
Il faut [Node.js](https://nodejs.org). Puis :

    node serveur-local.js 8771

et ouvrir http://localhost:8771/ (sur Mac : double-clic sur `Lancer SEB-SYNTHFOU.command`). Cliquer une fois dans la page pour activer le son.

## En ligne
https://seb102.github.io/seb-synthfou/ (ordinateur, Android, iPhone). Bouton ⛶ : plein écran ; sur iPhone, « Sur l’écran d’accueil ». Bouton ☰ : réglages.

## Jouer
- Menu **Pointeur** (barre du haut, souris en haut de l’écran) : Mains ou Tête.
- Devant la caméra : rester sur un bouton le bascule, sur un fader le saisit, sur une touche la joue.
- Clavier (AZERTY) : `AZERTYUIOP` boutons, `QSDFGHJKLM` faders (Maj pour descendre).
- Faders 1 à 9 : filtre, résonance, saturation, réduction d'échantillonnage, chorus, phaser, auto pan, delay, réverbération. Fader 10 : volume (80 % à l'ouverture).

## Gammes
Les boucles 5, 6, 8 et 9 suivent la tonique et le mode choisis (changement à la mesure suivante). L'application s'ouvre en Do mineur. « Libre » : boucle 5 en la mineur, 6, 8 et 9 en mi mineur.

## Licence
CC BY-NC 4.0, © 2026 Sébastien Gay. Les boucles sont synthétisées par `boucles.py`. Détection des mains et du visage : MediaPipe (Google, Apache 2.0).
