/**
 * Combien de commandes optimistes attendent encore leur réponse. Le temps réel s'en sert pour ne
 * pas relire la base au milieu d'une écriture : il remplacerait l'état optimiste par un état
 * d'avant, que la réponse attendue ne viendrait plus corriger.
 */
let enVol = 0

export const commandesEnVol = () => enVol
export function debutCommande() { enVol++ }
export function finCommande() { enVol = Math.max(0, enVol - 1) }
