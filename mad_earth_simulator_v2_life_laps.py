from __future__ import annotations

import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

FIRST_NAMES = [
    "Maria", "Joao", "Alice", "Danilo", "Nina", "Bruno", "Caio", "Lia", "Rafa", "Bia",
    "Otavio", "Iris", "Davi", "Maya", "Theo", "Gael", "Luna", "Noah", "Cora", "Vitor",
    "Sofia", "Igor", "Tais", "Nando", "Jade", "Enzo", "Clara", "Pietra", "Hugo", "Mila",
]
NICKNAMES = [
    "Neon", "Missil", "Faisca", "Ferrugem", "Turbo", "Cinza", "Foguete", "Prego", "Pixel", "Bomba",
    "Chiclete", "Canhao", "Fantasma", "Cobalto", "Radio", "Pistao", "Capota", "Laser", "Serragem", "Vespa",
]

TRAITS = {
    "Destemido": {"bonus": {"velocidade": 8, "estamina": 5, "carisma": 5}, "penalty": {"curvas": -6, "sobrevivencia": -6}},
    "Medroso": {"bonus": {"sobrevivencia": 10, "estamina": 6}, "penalty": {"velocidade": -6, "curvas": -5, "ataque": -8}},
    "Showman": {"bonus": {"carisma": 10, "fama": 5, "velocidade": 5, "ataque": 5}, "penalty": {"precisao": -8, "sobrevivencia": -8}},
    "Calculista": {"bonus": {"curvas": 8, "precisao": 10, "estamina": 5}, "penalty": {"carisma": -7, "fama": -4}},
    "Psicopata": {"bonus": {"ataque": 12, "velocidade": 5, "carisma": 5}, "penalty": {"sobrevivencia": -10, "precisao": -6}},
    "Sortudo": {"bonus": {"sorte": 15, "curvas": 4}, "penalty": {"precisao": -6}},
    "Veterano": {"bonus": {"precisao": 10, "velocidade": 6, "curvas": 6}, "penalty": {"estamina": -8, "sorte": -5}},
    "Ambicioso": {"bonus": {"fama": 10, "ataque": 5}, "penalty": {"carisma": -6}},
    "Humilde": {"bonus": {"carisma": 8, "fama": 5}, "penalty": {"ataque": -7}},
    "Oportunista": {"bonus": {"carisma": 5, "ataque": 8, "curvas": 5}, "penalty": {"precisao": -7, "estamina": -5}},
}

SKILLS = ["velocidade", "curvas", "precisao", "estamina", "ataque", "sobrevivencia", "sorte", "carisma", "fama"]


def clamp(value: float, low: int = 0, high: int = 100) -> int:
    return max(low, min(high, int(round(value))))


@dataclass
class Human:
    id: int
    name: str
    trait: str
    skills: Dict[str, int]
    alive: bool = True
    races: int = 0
    wins: int = 0
    podiums: int = 0
    kills: int = 0
    famous_kills: int = 0
    near_deaths: int = 0
    lucky_saves: int = 0
    total_damage_dealt: int = 0
    total_damage_taken: int = 0
    total_audience: int = 0
    points_gained: int = 0
    death_race: Optional[int] = None
    story: List[str] = field(default_factory=list)

    def effective(self, skill: str) -> int:
        trait = TRAITS[self.trait]
        return clamp(self.skills.get(skill, 0) + trait["bonus"].get(skill, 0) + trait["penalty"].get(skill, 0))


def make_humans(count: int) -> List[Human]:
    used = set()
    humans: List[Human] = []
    for i in range(1, count + 1):
        name = f"{random.choice(FIRST_NAMES)} {random.choice(NICKNAMES)}"
        while name in used:
            name = f"{random.choice(FIRST_NAMES)} {random.choice(NICKNAMES)}"
        used.add(name)
        trait = random.choice(list(TRAITS.keys()))
        skills = {
            "velocidade": random.randint(5, 65),
            "curvas": random.randint(5, 65),
            "precisao": random.randint(5, 65),
            "estamina": random.randint(5, 65),
            "ataque": random.randint(5, 65),
            "sobrevivencia": random.randint(5, 65),
            "sorte": random.randint(0, 55),
            "carisma": random.randint(0, 70),
            "fama": random.randint(0, 15),
        }
        humans.append(Human(i, name, trait, skills))
    return humans


def fatigue_multiplier(h: Human, lap_no: int, total_laps: int) -> float:
    """Estamina reduz a queda de atributos por volta."""
    progress = (lap_no - 1) / max(1, total_laps - 1)
    # Estamina 0 perde até 32% no fim; estamina 100 perde até 5%.
    max_loss = 0.32 - (h.effective("estamina") / 100) * 0.27
    return max(0.55, 1.0 - progress * max_loss)


def driving_score(h: Human, lap_no: int, total_laps: int) -> float:
    fatigue = fatigue_multiplier(h, lap_no, total_laps)
    return (
        h.effective("velocidade") * 0.34
        + h.effective("curvas") * 0.34
        + h.effective("precisao") * 0.22
        + h.effective("estamina") * 0.10
    ) * fatigue + random.gauss(0, 10)


def evasion_chance(h: Human, difficulty: int, lap_no: int, total_laps: int) -> int:
    fatigue = fatigue_multiplier(h, lap_no, total_laps)
    raw = (h.effective("sobrevivencia") * 0.55 + h.effective("precisao") * 0.25 + h.effective("sorte") * 0.15) * fatigue
    chance = 42 + raw * 0.62 - difficulty
    return clamp(chance, 8, 92)


def lucky_save(h: Human) -> bool:
    # Sorte alta não impede a desgraça, só deixa o humano sair respirando com 1 de vida.
    chance = clamp(4 + h.effective("sorte") * 0.42, 4, 48)
    return random.randint(1, 100) <= chance


def apply_damage(target: Human, incoming_damage: int, source: str, race_no: int, lap_no: int) -> Tuple[int, bool]:
    """Aplica dano. Retorna (dano_real, morreu)."""
    # Neste protótipo defesa base vem de um carro padrão + um tiquinho de precisão/estamina do humano.
    # Quando houver carros reais, substitui base_car_defense pelo valor do carro.
    base_car_defense = 6
    defense = base_car_defense + target.effective("precisao") * 0.08 + target.effective("estamina") * 0.05
    real_damage = max(1, int(round(incoming_damage - defense)))
    target.current_life -= real_damage  # type: ignore[attr-defined]
    target.total_damage_taken += real_damage

    if target.current_life <= 0:  # type: ignore[attr-defined]
        if lucky_save(target):
            target.current_life = 1  # type: ignore[attr-defined]
            target.lucky_saves += 1
            target.near_deaths += 1
            target.story.append(f"foi salvo pela sorte na volta {lap_no} da corrida {race_no} ({source})")
            return real_damage, False
        target.current_life = 0  # type: ignore[attr-defined]
        target.alive = False
        target.death_race = race_no
        target.story.append(f"morreu na volta {lap_no} da corrida {race_no} ({source})")
        return real_damage, True
    return real_damage, False


def choose_target(attacker: Human, candidates: List[Human]) -> Optional[Human]:
    living = [h for h in candidates if h.alive and h is not attacker]
    if not living:
        return None
    # Psicopata e Showman tendem a mirar gente famosa. Porque audiência, né, o inferno tem métricas.
    if attacker.trait in {"Psicopata", "Showman", "Oportunista"} and random.random() < 0.55:
        return max(living, key=lambda h: h.skills["fama"] + h.total_audience / 250)
    return random.choice(living)


def lap_events(race_no: int, lap_no: int, total_laps: int, participants: List[Human], logs: List[Dict]) -> None:
    living = [h for h in participants if h.alive]
    if len(living) <= 1:
        return

    for h in list(living):
        if not h.alive:
            continue

        # Armadilhas/minas por volta. Sobrevivência evita, dano tira vida.
        trap_chance = 0.28
        if h.trait == "Destemido":
            trap_chance += 0.04
        if h.trait == "Medroso":
            trap_chance -= 0.04
        if random.random() < trap_chance:
            difficulty = random.randint(25, 70)
            if random.randint(1, 100) > evasion_chance(h, difficulty, lap_no, total_laps):
                damage = random.randint(22, 58)
                real_damage, died = apply_damage(h, damage, "mina/armadilha", race_no, lap_no)
                logs.append({"corrida": race_no, "volta": lap_no, "evento": "armadilha", "piloto": h.name, "alvo": "-", "dano": real_damage, "vida": h.current_life, "morte": died})  # type: ignore[attr-defined]
            else:
                h.evaded_traps += 1  # type: ignore[attr-defined]

        if not h.alive:
            continue

        # Ataque por volta. Ataque define chance e dano; precisão ajuda acerto.
        attack_desire = h.effective("ataque") * 0.0062
        if h.trait == "Psicopata":
            attack_desire += 0.19
        if h.trait == "Showman":
            attack_desire += 0.11
        if h.trait == "Medroso":
            attack_desire -= 0.08

        if random.random() < max(0.04, min(0.68, attack_desire)):
            target = choose_target(h, participants)
            if not target:
                continue
            hit_chance = clamp(35 + h.effective("precisao") * 0.36 + h.effective("ataque") * 0.18 - target.effective("sobrevivencia") * 0.18, 10, 90)
            if random.randint(1, 100) <= hit_chance:
                raw_damage = random.randint(18, 42) + int(h.effective("ataque") * 0.48)
                real_damage, died = apply_damage(target, raw_damage, f"ataque de {h.name}", race_no, lap_no)
                h.total_damage_dealt += real_damage
                if died:
                    h.kills += 1
                    if target.skills["fama"] >= 35 or target.total_audience >= 700:
                        h.famous_kills += 1
                logs.append({"corrida": race_no, "volta": lap_no, "evento": "ataque", "piloto": h.name, "alvo": target.name, "dano": real_damage, "vida": target.current_life, "morte": died})  # type: ignore[attr-defined]
            else:
                logs.append({"corrida": race_no, "volta": lap_no, "evento": "ataque errou", "piloto": h.name, "alvo": target.name, "dano": 0, "vida": target.current_life, "morte": False})  # type: ignore[attr-defined]


def assign_points(h: Human, pos: int, survived: bool, life: int, kills_this_race: int, famous_kills_this_race: int) -> int:
    points = 0
    if pos == 1:
        points += 5
        h.wins += 1
    elif pos == 2:
        points += 3
    elif pos == 3:
        points += 2
    if pos <= 3:
        h.podiums += 1
    if survived:
        points += 1
        if life <= 15:
            points += 2
            h.near_deaths += 1
    points += kills_this_race + famous_kills_this_race
    return min(points, 10)


def spend_points(h: Human, points: int, ctx: Dict[str, int | bool]) -> None:
    priorities: List[str] = []
    if ctx.get("won"):
        priorities += ["velocidade", "curvas", "precisao"]
    if int(ctx.get("kills", 0)) > 0:
        priorities += ["ataque", "carisma", "fama"]
    if ctx.get("near_death"):
        priorities += ["sorte", "sobrevivencia", "carisma"]
    if ctx.get("lucky_save"):
        priorities += ["sorte", "sobrevivencia"]
    if ctx.get("clean_survival"):
        priorities += ["sobrevivencia", "precisao"]
    if int(ctx.get("evaded_traps", 0)) >= 3:
        priorities += ["sobrevivencia", "precisao", "fama"]
    if not priorities:
        priorities = ["velocidade", "curvas", "precisao", "estamina", "ataque", "sobrevivencia", "carisma"]

    for _ in range(points):
        skill = random.choice(priorities)
        h.skills[skill] = clamp(h.skills[skill] + 1)
    h.points_gained += points


def simulate_race(race_no: int, humans: List[Human], laps: int) -> Tuple[List[Dict], List[Dict]]:
    participants = [h for h in humans if h.alive]
    for h in participants:
        h.current_life = 100  # type: ignore[attr-defined]
        h.race_damage_dealt = 0  # type: ignore[attr-defined]
        h.race_kills_start = h.kills  # type: ignore[attr-defined]
        h.race_famous_kills_start = h.famous_kills  # type: ignore[attr-defined]
        h.evaded_traps = 0  # type: ignore[attr-defined]
        h.races += 1

    event_logs: List[Dict] = []
    lap_points: Dict[int, float] = {h.id: 0.0 for h in participants}

    for lap_no in range(1, laps + 1):
        living = [h for h in participants if h.alive]
        if len(living) <= 1:
            break
        # Pontuação por volta. Vida baixa pesa, porque carro fumegando não faz milagre. Geralmente.
        scores = []
        for h in living:
            life_factor = 0.60 + (h.current_life / 100) * 0.40  # type: ignore[attr-defined]
            score = driving_score(h, lap_no, laps) * life_factor
            scores.append((score, h))
        scores.sort(key=lambda x: x[0], reverse=True)
        for rank, (score, h) in enumerate(scores, 1):
            lap_points[h.id] += max(1, len(scores) - rank + 1) + score / 100
        lap_events(race_no, lap_no, laps, participants, event_logs)

    # Resultado final: mortos ficam atrás; vivos ordenam por desempenho acumulado.
    final_rank = sorted(
        participants,
        key=lambda h: (h.alive, lap_points[h.id], h.current_life),  # type: ignore[attr-defined]
        reverse=True,
    )

    race_rows: List[Dict] = []
    for pos, h in enumerate(final_rank, start=1):
        survived = h.alive
        life = int(h.current_life)  # type: ignore[attr-defined]
        kills_this_race = h.kills - h.race_kills_start  # type: ignore[attr-defined]
        famous_this_race = h.famous_kills - h.race_famous_kills_start  # type: ignore[attr-defined]
        near_death = survived and life <= 15
        clean_survival = survived and life >= 90 and kills_this_race == 0
        points = assign_points(h, pos, survived, life, kills_this_race, famous_this_race)

        audience = int(
            h.effective("carisma") * 1.7
            + h.skills["fama"] * 2.2
            + kills_this_race * 60
            + famous_this_race * 130
            + h.total_damage_dealt * 0.12
            + (100 if near_death else 0)
            + (150 if h.lucky_saves else 0)
            + (130 if pos == 1 and survived else 0)
            + (85 if not survived else 0)
            + random.randint(0, 95)
        )
        h.total_audience += audience
        h.skills["fama"] = clamp(h.skills["fama"] + audience // 200 + kills_this_race * 2 + (3 if pos == 1 and survived else 0))

        if survived and points:
            spend_points(
                h,
                points,
                {
                    "won": pos == 1,
                    "kills": kills_this_race,
                    "near_death": near_death,
                    "lucky_save": h.lucky_saves > 0,
                    "clean_survival": clean_survival,
                    "evaded_traps": h.evaded_traps,  # type: ignore[attr-defined]
                },
            )
            h.story.append(f"sobreviveu à corrida {race_no} em {pos}º com {life} de vida")

        race_rows.append(
            {
                "corrida": race_no,
                "pos": pos,
                "nome": h.name,
                "traco": h.trait,
                "status": "VIVO" if survived else "MORTO",
                "vida": life,
                "kills": kills_this_race,
                "kill_famoso": famous_this_race,
                "pontos": points,
                "audiencia_M": audience,
                "voltas_vivo": laps if survived else _death_lap_from_story(h, race_no),
            }
        )
    return race_rows, event_logs


def _death_lap_from_story(h: Human, race_no: int) -> int:
    for item in reversed(h.story):
        if f"corrida {race_no}" in item and "volta" in item:
            try:
                return int(item.split("volta ")[1].split(" ")[0])
            except Exception:
                return 0
    return 0


def simulate_championship(human_count: int = 50, races: int = 8, laps: int = 8, seed: Optional[int] = None):
    random.seed(seed) if seed is not None else random.seed()
    humans = make_humans(human_count)
    race_logs: List[Dict] = []
    event_logs: List[Dict] = []

    for r in range(1, races + 1):
        alive_count = len([h for h in humans if h.alive])
        if alive_count <= 1:
            break
        rows, events = simulate_race(r, humans, laps)
        race_logs.extend(rows)
        event_logs.extend(events)
    return humans, race_logs, event_logs


def print_race_summary(logs: List[Dict], race_no: int) -> None:
    race = [x for x in logs if x["corrida"] == race_no]
    if not race:
        return
    starters = len(race)
    survivors = sum(1 for row in race if row["status"] == "VIVO")
    deaths = starters - survivors
    print(f"\n=== CORRIDA {race_no} | largaram {starters} | sobreviveram {survivors} | mortes {deaths} ===")
    for row in race[:10]:
        print(
            f"{row['pos']:>2}º | {row['nome']:<18} | {row['status']:<5} | "
            f"vida {row['vida']:>3} | kills {row['kills']} | audiência {row['audiencia_M']}M"
        )


def print_final_report(humans: List[Human], logs: List[Dict], events: List[Dict]) -> None:
    alive = [h for h in humans if h.alive]
    dead = [h for h in humans if not h.alive]
    sporty = sorted(humans, key=lambda h: (h.wins, h.podiums, h.kills, h.total_audience), reverse=True)
    audience = sorted(humans, key=lambda h: h.total_audience, reverse=True)
    killers = sorted(humans, key=lambda h: (h.kills, h.famous_kills, h.total_damage_dealt), reverse=True)

    print("\n==============================")
    print("RELATÓRIO FINAL - HUMAN DEATH PRIX")
    print("==============================")
    print(f"Humanos comprados: {len(humans)}")
    print(f"Sobreviventes finais: {len(alive)}")
    print(f"Mortos transmitidos: {len(dead)}")
    print(f"Eventos simulados por volta: {len(events)}")

    if sporty:
        champ, celeb, butcher = sporty[0], audience[0], killers[0]
        print(f"\nCampeão esportivo: {champ.name} ({champ.wins} vitórias, {champ.podiums} pódios, {'vivo' if champ.alive else 'morto'})")
        print(f"Campeão de audiência: {celeb.name} ({celeb.total_audience}M, {'vivo' if celeb.alive else 'morto'})")
        print(f"Maior assassino: {butcher.name} ({butcher.kills} kills, {butcher.famous_kills} kill(s) famoso(s))")

    print("\nFUNIL DO CAMPEONATO")
    for race_no in sorted(set(row["corrida"] for row in logs)):
        race = [x for x in logs if x["corrida"] == race_no]
        print(f"Corrida {race_no}: largaram {len(race):>2} | sobreviveram {sum(1 for x in race if x['status'] == 'VIVO'):>2}")

    print("\nTOP 10 AUDIÊNCIA")
    for i, h in enumerate(audience[:10], 1):
        print(f"{i:>2}. {h.name:<18} | {h.trait:<11} | {'VIVO' if h.alive else 'MORTO':<5} | {h.total_audience:>5}M | fama {h.skills['fama']:>3} | kills {h.kills}")

    print("\nRELATÓRIO NARRATIVO DOS 15 MAIS RELEVANTES")
    for h in audience[:15]:
        fate = "sobreviveu para ser vendido mais caro" if h.alive else f"morreu na corrida {h.death_race} e virou conteúdo premium"
        print(f"- {h.name} ({h.trait}): {h.races} corridas, {h.wins} vitórias, {h.kills} kills, fama {h.skills['fama']}. {fate}.")


def menu() -> None:
    print("MAD EARTH - Simulador V2: Vida + Voltas")
    print("50 humanos largam na primeira corrida. Depois só corre quem ainda respira. It's only humans after all.\n")

    seed_input = input("Seed inicial (enter para aleatória): ").strip()
    seed = int(seed_input) if seed_input.isdigit() else None

    while True:
        humans, logs, events = simulate_championship(seed=seed)
        for r in sorted(set(row["corrida"] for row in logs)):
            print_race_summary(logs, r)
        print_final_report(humans, logs, events)

        print("\nOpções:")
        print("1 - Rejogar com nova seed aleatória")
        print("2 - Rejogar com seed específica")
        print("3 - Sair")
        choice = input("Escolha: ").strip()
        if choice == "1":
            seed = None
        elif choice == "2":
            new_seed = input("Digite a seed numérica: ").strip()
            seed = int(new_seed) if new_seed.isdigit() else None
        else:
            break


if __name__ == "__main__":
    menu()
