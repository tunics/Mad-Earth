from __future__ import annotations

import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

FIRST_NAMES = [
    "Maria", "Joao", "Alice", "Danilo", "Nina", "Bruno", "Caio", "Lia", "Rafa", "Bia",
    "Otavio", "Iris", "Davi", "Maya", "Theo", "Gael", "Luna", "Noah", "Cora", "Vitor",
    "Sofia", "Igor", "Tais", "Nando", "Jade", "Enzo", "Clara", "Pietra", "Hugo", "Mila",
    "Aline", "Andre", "Arthur", "Bianca", "Breno", "Camila", "Cecilia", "Ciro", "Diego", "Eduarda",
    "Elisa", "Eloy", "Fabio", "Felipe", "Flavia", "Gabi", "Gil", "Helena", "Ian", "Isis",
    "Ivo", "Julia", "Kai", "Katia", "Leo", "Levi", "Livia", "Loren", "Lucas", "Maia",
    "Marcos", "Mauro", "Mel", "Mika", "Murilo", "Nadia", "Nico", "Olga", "Omar", "Paola",
    "Paulo", "Ravi", "Renan", "Rita", "Ruan", "Sara", "Silas", "Tadeu", "Tina", "Ugo",
    "Val", "Yago", "Yara", "Zeca", "Zoe", "Akira", "Amara", "Dara", "Erik", "Freya",
    "Hana", "Jin", "Kira", "Malik", "Nora", "Rami", "Samir", "Tara", "Uma", "Zion",
]

LAST_NAMES = [
    "Silva", "Santos", "Oliveira", "Souza", "Lima", "Costa", "Pereira", "Almeida", "Rocha", "Nunes",
    "Mendes", "Barros", "Freitas", "Moura", "Ramos", "Cardoso", "Teixeira", "Correia", "Castro", "Araujo",
    "Ferreira", "Carvalho", "Gomes", "Martins", "Ribeiro", "Monteiro", "Moreira", "Vieira", "Moraes", "Dias",
    "Reis", "Cunha", "Campos", "Pinto", "Machado", "Borges", "Coelho", "Farias", "Duarte", "Tavares",
    "Siqueira", "Fonseca", "Macedo", "Paiva", "Bastos", "Navarro", "Valente", "Amaral", "Franco", "Vargas",
    "Nakamura", "Tanaka", "Sato", "Kobayashi", "Yamada", "Suzuki", "Kim", "Park", "Lee", "Choi",
    "Okafor", "Diallo", "Mensah", "Kamara", "Ndlovu", "Adebayo", "Bello", "Zuma", "Sow", "Traore",
    "Ivanov", "Petrov", "Volkov", "Orlov", "Sokolov", "Popov", "Kozlov", "Novak", "Kovac", "Horvat",
    "Moreau", "Laurent", "Dubois", "Leroy", "Fournier", "Bernard", "Rossi", "Romano", "Conti", "Ferrari",
    "Muller", "Weber", "Wagner", "Becker", "Fischer", "Schmidt", "Anders", "Eriksen", "Lind", "Storm",
]

# Sobrenomes compostos aumentam o catálogo sem tornar os apelidos difíceis de lembrar.
LAST_NAMES += [f"De {surname}" for surname in LAST_NAMES]

ANIMAL_NICKNAMES = [
    "Abutre", "Aguia", "Aranha", "Bagre", "Besouro", "Bode", "Bufalo", "Cabra", "Cachorro", "Camelo",
    "Carcará", "Cavalo", "Chacal", "Cobra", "Coruja", "Corvo", "Coiote", "Doninha", "Escorpiao", "Falcao",
    "Formiga", "Gambá", "Gato", "Gaviao", "Hiena", "Javali", "Lagarto", "Lebre", "Leopardo", "Lince",
    "Lobo", "Marimbondo", "Morcego", "Mosca", "Onca", "Pantera", "Pardal", "Polvo", "Puma", "Rato",
    "Rinoceronte", "Sapo", "Serpente", "Tatu", "Tigre", "Touro", "Urso", "Vespa", "Viúva", "Zangao",
]

OBJECT_NICKNAMES = [
    "Agulha", "Alicate", "Ancora", "Arpao", "Bala", "Barril", "Bastao", "Bateria", "Bigorna", "Bisturi",
    "Bomba", "Broca", "Cabo", "Cadeado", "Canhao", "Capacete", "Chave", "Chicote", "Clava", "Corrente",
    "Dardo", "Escudo", "Espeto", "Estilhaço", "Faca", "Foice", "Furadeira", "Gancho", "Garfo", "Granada",
    "Lamina", "Lanterna", "Machado", "Martelo", "Missil", "Motor", "Navalha", "Parafuso", "Pistao", "Prego",
    "Radio", "Serra", "Sirene", "Torpedo", "Trator", "Turbina", "Vela", "Vidro", "Volante", "Ziper",
]

TAUNT_NICKNAMES = [
    "Azarado", "Babaca", "Bananão", "Barulhento", "Bocudo", "Cabeçudo", "Canalha", "Careca", "Cascudo", "Chato",
    "Chorão", "Covarde", "Debiloide", "Desastre", "Doido", "Encrenca", "Entulho", "Farsante", "Fedido", "Fracasso",
    "Frouxo", "Ignorante", "Imundo", "Inutil", "Jumento", "Lerdo", "Maldito", "Maluco", "Manco", "Marrento",
    "Miseravel", "Mofado", "Nojento", "Otario", "Palhaço", "Pamonha", "Pateta", "Perdido", "Pilantra", "Podre",
    "Presunçoso", "Quebrado", "Ranho", "Ruina", "Safado", "Tapado", "Traste", "Trouxa", "Vagabundo", "Zicado",
]

ADJECTIVE_NICKNAMES = [
    "Amargo", "Brabo", "Bruto", "Cego", "Cinza", "Cruel", "Danado", "Eletrico", "Esperto", "Farejador",
    "Fatal", "Feroz", "Frio", "Furioso", "Gelado", "Gigante", "Insano", "Ligeiro", "Louco", "Macabro",
    "Mortal", "Nervoso", "Noturno", "Pesado", "Quente", "Rapido", "Rubro", "Selvagem", "Sombrio", "Surdo",
    "Torto", "Valente", "Veloz", "Vingador", "Violento", "Afiado", "Blindado", "Certeiro", "Daninho", "Explosivo",
    "Faminto", "Implacavel", "Incansavel", "Indomavel", "Misterioso", "Raivoso", "Rasteiro", "Sangrento", "Sinistro", "Toxico",
]

STREET_NICKNAMES = [
    "Brasa", "Caos", "Capota", "Caveira", "Chiclete", "Cobalto", "Cometa", "Cromo", "Eco", "Faisca",
    "Fantasma", "Ferrugem", "Foguete", "Fumaça", "Gelo", "Laser", "Neon", "Nitro", "Pixel", "Poeira",
    "Sucata", "Tempestade", "Trovao", "Turbo", "Veneno", "Zero", "Asfalto", "Faísca", "Fuligem", "Graxa",
    "Impacto", "Neblina", "Oleo", "Racha", "Rasante", "Reator", "Risco", "Sombra", "Tremor", "Vortice",
]

COMPOUND_NICKNAMES = [
    "Cao Louco", "Cobra Cega", "Ferro Velho", "Fogo Frio", "Gato Preto",
    "Mao Pesada", "Olho Torto", "Osso Duro", "Pe de Chumbo", "Sangue Frio",
]

NICKNAMES = (
    ANIMAL_NICKNAMES
    + OBJECT_NICKNAMES
    + TAUNT_NICKNAMES
    + ADJECTIVE_NICKNAMES
    + STREET_NICKNAMES
    + COMPOUND_NICKNAMES
)
NAME_COMBINATION_COUNT = len(FIRST_NAMES) * len(LAST_NAMES) * len(NICKNAMES)

TRAITS = {
    "Destemido": {"bonus": {"velocidade": 4, "estamina": 3, "carisma": 5}, "penalty": {"curvas": -6, "sobrevivencia": -6}},
    "Medroso": {"bonus": {"sobrevivencia": 10, "estamina": 6}, "penalty": {"velocidade": -6, "curvas": -5, "ataque": -8}},
    "Showman": {"bonus": {"carisma": 10, "fama": 5, "velocidade": 5, "ataque": 5}, "penalty": {"precisao": -8, "sobrevivencia": -8}},
    "Calculista": {"bonus": {"curvas": 6, "precisao": 6, "estamina": 2}, "penalty": {"velocidade": -3, "carisma": -7, "fama": -4}},
    "Psicopata": {"bonus": {"ataque": 12, "velocidade": 5, "carisma": 5}, "penalty": {"sobrevivencia": -10, "precisao": -6}},
    "Sortudo": {"bonus": {"sorte": 15, "curvas": 4}, "penalty": {"precisao": -6}},
    "Veterano": {"bonus": {"precisao": 10, "velocidade": 6, "curvas": 6}, "penalty": {"estamina": -8, "sorte": -5}},
    "Ambicioso": {"bonus": {"fama": 10, "ataque": 5}, "penalty": {"carisma": -6}},
    "Humilde": {"bonus": {"carisma": 8, "fama": 5}, "penalty": {"ataque": -7}},
    "Oportunista": {"bonus": {"carisma": 5, "ataque": 8, "curvas": 5}, "penalty": {"precisao": -7, "estamina": -5}},
    "Vingativo": {"bonus": {"ataque": 10, "velocidade": 5, "fama": 5}, "penalty": {"precisao": -6, "sobrevivencia": -8}},
}

PERMANENT_TRAIT_WEIGHTS = {
    "Ambicioso": 20,
    "Humilde": 18,
    "Oportunista": 16,
    "Sortudo": 15,
    "Calculista": 12,
    "Psicopata": 8,
    "Vingativo": 6,
    "Veterano": 5,
}

TRAIT_RARITY = {
    "Ambicioso": "Comum",
    "Humilde": "Comum",
    "Oportunista": "Incomum",
    "Sortudo": "Incomum",
    "Calculista": "Raro",
    "Psicopata": "Épico",
    "Vingativo": "Raro",
    "Veterano": "Épico",
}

TEMPORARY_TRAITS = {"Destemido", "Medroso", "Showman"}
TEMPORARY_TRAIT_MAX_RACES = 2
CHAMPIONSHIP_AUDIENCE_BONUS = 200
MISSILE_DAMAGE = 70
MINE_DAMAGE_MIN = 35
MINE_DAMAGE_MAX = 70
BULLET_DAMAGE_MIN = 10
BULLET_DAMAGE_MAX = 16

SKILLS = ["velocidade", "curvas", "precisao", "estamina", "ataque", "sobrevivencia", "sorte", "carisma", "fama"]


def clamp(value: float, low: int = 0, high: int = 100) -> int:
    return max(low, min(high, int(round(value))))


@dataclass
class Human:
    id: int
    name: str
    trait: str
    skills: Dict[str, int]
    rarity: str = ""
    temporary_trait: Optional[str] = None
    temporary_trait_races: int = 0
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
    championship_points: int = 0
    championship_audience_bonus: int = 0
    death_race: Optional[int] = None
    story: List[str] = field(default_factory=list)
    # Campos de armas (inicializados em cada corrida)
    missiles: int = 0
    mines: int = 0
    bullets: int = 0
    weapons_used: Dict[str, int] = field(default_factory=lambda: {"missile": 0, "mine": 0, "bullets": 0})
    # Rastreamento cumulativo de armas ao longo de todo o campeonato
    total_missiles_used: int = 0
    total_mines_used: int = 0
    total_bullets_used: int = 0

    def __post_init__(self) -> None:
        if not self.rarity:
            self.rarity = TRAIT_RARITY.get(self.trait, "Comum")

    def has_trait(self, trait: str) -> bool:
        return self.trait == trait or self.temporary_trait == trait

    def active_traits(self) -> List[str]:
        traits = [self.trait]
        if self.temporary_trait and self.temporary_trait_races > 0:
            traits.append(self.temporary_trait)
        return traits

    def effective(self, skill: str) -> int:
        value = self.skills.get(skill, 0)
        for trait_name in self.active_traits():
            trait = TRAITS[trait_name]
            value += trait["bonus"].get(skill, 0)
            value += trait["penalty"].get(skill, 0)
        return clamp(value)


def make_humans(count: int) -> List[Human]:
    if count > NAME_COMBINATION_COUNT:
        raise ValueError(
            f"Não é possível criar {count} nomes únicos; "
            f"o catálogo suporta {NAME_COMBINATION_COUNT}."
        )

    humans: List[Human] = []
    name_indexes = random.sample(range(NAME_COMBINATION_COUNT), count)
    combinations_per_first_name = len(LAST_NAMES) * len(NICKNAMES)

    for i, name_index in enumerate(name_indexes, start=1):
        first_name_index, remainder = divmod(name_index, combinations_per_first_name)
        last_name_index, nickname_index = divmod(remainder, len(NICKNAMES))
        name = (
            f'{FIRST_NAMES[first_name_index]} '
            f'{LAST_NAMES[last_name_index]} '
            f'"{NICKNAMES[nickname_index]}"'
        )
        trait = random.choices(
            list(PERMANENT_TRAIT_WEIGHTS),
            weights=list(PERMANENT_TRAIT_WEIGHTS.values()),
            k=1,
        )[0]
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
        humans.append(Human(i, name, trait, skills, rarity=TRAIT_RARITY[trait]))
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
    # Mísseis reduzem a defesa do alvo em 50%.
    base_car_defense = 6
    if "míssil" in source.lower():
        base_car_defense = base_car_defense * 0.5
    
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


def get_missile_preference(trait: str) -> float:
    """Retorna probabilidade de usar míssil por traço de personalidade."""
    preferences = {
        "Psicopata": 0.80,      # Agressivo, quer kills
        "Showman": 0.75,        # Quer explosões para audiência
        "Ambicioso": 0.65,      # Quer matar para fama
        "Oportunista": 0.60,    # Versátil
        "Destemido": 0.60,      # Corajoso
        "Calculista": 0.55,     # Estratégico
        "Veterano": 0.55,       # Experiente
        "Sortudo": 0.50,        # Toma risco moderado
        "Humilde": 0.35,        # Pacífico
        "Medroso": 0.25,        # Conservador, defesa
        "Vingativo": 0.75,      # Busca retaliação imediata
    }
    return preferences.get(trait, 0.50)


def active_missile_preference(h: Human) -> float:
    """O traço mais agressivo ativo define a preferência por míssil."""
    return max(get_missile_preference(trait) for trait in h.active_traits())


def choose_target(attacker: Human, candidates: List[Human]) -> Optional[Human]:
    living = [h for h in candidates if h.alive and h is not attacker]
    if not living:
        return None
    # Psicopata e Showman tendem a mirar gente famosa. Porque audiência, né, o inferno tem métricas.
    if any(attacker.has_trait(trait) for trait in {"Psicopata", "Showman", "Oportunista", "Vingativo"}) and random.random() < 0.55:
        return max(living, key=lambda h: h.skills["fama"] + h.total_audience / 250)
    return random.choice(living)


def use_missile(attacker: Human, target: Human, race_no: int, lap_no: int, logs: List[Dict]) -> bool:
    """Tenta usar míssil. Retorna se acertou."""
    if attacker.missiles <= 0:
        return False
    
    attacker.missiles -= 1
    attacker.weapons_used["missile"] += 1
    attacker.total_missiles_used += 1
    
    hit_chance = clamp(60 + attacker.effective("precisao") * 0.3 - target.effective("sobrevivencia") * 0.2, 15, 85)
    if random.randint(1, 100) <= hit_chance:
        raw_damage = MISSILE_DAMAGE
        real_damage, died = apply_damage(target, raw_damage, f"míssil de {attacker.name}", race_no, lap_no)
        attacker.total_damage_dealt += real_damage
        if died:
            attacker.kills += 1
            if target.skills["fama"] >= 35 or target.total_audience >= 700:
                attacker.famous_kills += 1
        logs.append({
            "corrida": race_no, "volta": lap_no, "evento": "míssil", 
            "piloto": attacker.name, "alvo": target.name, 
            "dano": real_damage, "vida": target.current_life, "morte": died
        })
        return True
    else:
        logs.append({
            "corrida": race_no, "volta": lap_no, "evento": "míssil errou", 
            "piloto": attacker.name, "alvo": target.name, 
            "dano": 0, "vida": target.current_life, "morte": False
        })
        return False


def use_mine(attacker: Human, race_no: int, lap_no: int, logs: List[Dict], participants: List[Human]) -> bool:
    """Coloca mina e tenta atingir alguém que passa. Retorna se detonou."""
    if attacker.mines <= 0:
        return False
    
    attacker.mines -= 1
    attacker.weapons_used["mine"] += 1
    attacker.total_mines_used += 1
    
    # Mina afeta qualquer um que passar (exceto quem colocou) com probabilidade.
    candidates = [h for h in participants if h.alive and h is not attacker]
    if not candidates:
        return False
    
    # Apenas alguns são atingidos por volta.
    if random.random() < 0.4:
        target = random.choice(candidates)
        difficulty = random.randint(25, 70)
        if random.randint(1, 100) > evasion_chance(target, difficulty, lap_no, 8):
            raw_damage = random.randint(MINE_DAMAGE_MIN, MINE_DAMAGE_MAX)
            real_damage, died = apply_damage(target, raw_damage, f"mina colocada por {attacker.name}", race_no, lap_no)
            attacker.total_damage_dealt += real_damage
            if died:
                attacker.kills += 1
                if target.skills["fama"] >= 35 or target.total_audience >= 700:
                    attacker.famous_kills += 1
            logs.append({
                "corrida": race_no, "volta": lap_no, "evento": "mina", 
                "piloto": attacker.name, "alvo": target.name, 
                "dano": real_damage, "vida": target.current_life, "morte": died
            })
            return True
    return False


def use_bullets(attacker: Human, target: Human, race_no: int, lap_no: int, logs: List[Dict]) -> bool:
    """Dispara rajada de metralhadora. Consome 3-8 tiros."""
    if attacker.bullets <= 0:
        return False
    
    bullets_fired = min(random.randint(3, 8), attacker.bullets)
    attacker.bullets -= bullets_fired
    attacker.weapons_used["bullets"] += bullets_fired
    attacker.total_bullets_used += bullets_fired
    
    total_damage = 0
    hit_count = 0
    died = False
    
    # Cada tiro tem chance e dano independentes. A defesa é aplicada por acerto,
    # permitindo que pilotos mais resistentes absorvam melhor a rajada.
    for _ in range(bullets_fired):
        if not target.alive:
            break
        hit_chance = clamp(40 + attacker.effective("precisao") * 0.4 - target.effective("sobrevivencia") * 0.1, 15, 75)
        if random.randint(1, 100) <= hit_chance:
            hit_count += 1
            raw_damage = random.randint(BULLET_DAMAGE_MIN, BULLET_DAMAGE_MAX)
            real_damage, died = apply_damage(
                target,
                raw_damage,
                f"metralhadora de {attacker.name}",
                race_no,
                lap_no,
            )
            total_damage += real_damage
            attacker.total_damage_dealt += real_damage
            if died:
                attacker.kills += 1
                if target.skills["fama"] >= 35 or target.total_audience >= 700:
                    attacker.famous_kills += 1

    if hit_count > 0:
        logs.append({
            "corrida": race_no, "volta": lap_no, "evento": "metralhadora", 
            "piloto": attacker.name, "alvo": target.name, 
            "dano": total_damage, "vida": target.current_life, "morte": died,
            "tiros": bullets_fired, "acertos": hit_count
        })
        return True
    else:
        logs.append({
            "corrida": race_no, "volta": lap_no, "evento": "metralhadora errou", 
            "piloto": attacker.name, "alvo": target.name, 
            "dano": 0, "vida": target.current_life, "morte": False,
            "tiros": bullets_fired, "acertos": 0
        })
        return False


def lap_events(race_no: int, lap_no: int, total_laps: int, participants: List[Human], logs: List[Dict]) -> None:
    living = [h for h in participants if h.alive]
    if len(living) <= 1:
        return

    for h in list(living):
        if not h.alive:
            continue

        # Armadilhas/minas ambientais por volta. Sobrevivência evita, dano tira vida.
        trap_chance = 0.20
        if h.has_trait("Destemido"):
            trap_chance += 0.04
        if h.has_trait("Medroso"):
            trap_chance -= 0.04
        if random.random() < trap_chance:
            difficulty = random.randint(25, 70)
            if random.randint(1, 100) > evasion_chance(h, difficulty, lap_no, total_laps):
                damage = random.randint(16, 44)
                real_damage, died = apply_damage(h, damage, "armadilha ambiental", race_no, lap_no)
                logs.append({"corrida": race_no, "volta": lap_no, "evento": "armadilha", "piloto": h.name, "alvo": "-", "dano": real_damage, "vida": h.current_life, "morte": died})  # type: ignore[attr-defined]
            else:
                h.evaded_traps += 1  # type: ignore[attr-defined]

        if not h.alive:
            continue

        # Decisão de ataque: míssil prioritário se vida alvo <= 30, senão segue estratégia por traço.
        attack_desire = h.effective("ataque") * 0.0062
        if h.has_trait("Psicopata"):
            attack_desire += 0.19
        if h.has_trait("Showman"):
            attack_desire += 0.11
        if h.has_trait("Vingativo"):
            attack_desire += 0.14
        if h.has_trait("Medroso"):
            attack_desire -= 0.08

        if random.random() < max(0.04, min(0.68, attack_desire)):
            target = choose_target(h, participants)
            if not target:
                continue
            
            # Estratégia de armas: uso por preferência de traço
            # Prioridade 1: Usar míssil conforme preferência do traço (aumentada)
            missile_chance = active_missile_preference(h)
            if h.missiles > 0 and random.random() < missile_chance:
                use_missile(h, target, race_no, lap_no, logs)
            # Prioridade 2: Psicopata/Showman podem preferir metralhadora para mais eventos
            elif (h.has_trait("Psicopata") or h.has_trait("Showman")) and h.bullets > 15 and random.random() < 0.5:
                # 50% chance de preferir metralhadora para "show".
                use_bullets(h, target, race_no, lap_no, logs)
            # Prioridade 3: Usar metralhadora se tem tiros
            elif h.bullets > 0:
                use_bullets(h, target, race_no, lap_no, logs)
            else:
                # Sem armas: ataque clássico.
                hit_chance = clamp(35 + h.effective("precisao") * 0.36 + h.effective("ataque") * 0.18 - target.effective("sobrevivencia") * 0.18, 10, 90)
                if random.randint(1, 100) <= hit_chance:
                    raw_damage = random.randint(18, 42) + int(h.effective("ataque") * 0.48)
                    real_damage, died = apply_damage(target, raw_damage, f"ataque corpo a corpo de {h.name}", race_no, lap_no)
                    h.total_damage_dealt += real_damage
                    if died:
                        h.kills += 1
                        if target.skills["fama"] >= 35 or target.total_audience >= 700:
                            h.famous_kills += 1
                    logs.append({"corrida": race_no, "volta": lap_no, "evento": "ataque", "piloto": h.name, "alvo": target.name, "dano": real_damage, "vida": target.current_life, "morte": died})  # type: ignore[attr-defined]
                else:
                    logs.append({"corrida": race_no, "volta": lap_no, "evento": "ataque errou", "piloto": h.name, "alvo": target.name, "dano": 0, "vida": target.current_life, "morte": False})  # type: ignore[attr-defined]
        
        if not h.alive:
            continue
        
        # Minas como defesa estratégica (rara).
        if h.mines > 0 and random.random() < 0.08:
            use_mine(h, race_no, lap_no, logs, participants)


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


def assign_championship_points(
    h: Human,
    pos: int,
    survived: bool,
    kills_this_race: int,
    famous_kills_this_race: int,
) -> int:
    points = {1: 10, 2: 6, 3: 4}.get(pos, 0)
    if survived:
        points += 2
    points += kills_this_race
    points += famous_kills_this_race * 2
    h.championship_points += points
    return points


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


def update_temporary_trait(
    h: Human,
    race_no: int,
    *,
    won: bool,
    near_death: bool,
    lucky_save_this_race: bool,
    famous_kills: int,
    audience: int,
) -> None:
    """Encerra a duração atual e escolhe o estado das próximas duas corridas."""
    if h.temporary_trait_races > 0:
        h.temporary_trait_races -= 1
        if h.temporary_trait_races == 0:
            h.story.append(f"deixou de ser {h.temporary_trait} após a corrida {race_no}")
            h.temporary_trait = None

    acquired: Optional[str] = None
    reason = ""
    if famous_kills > 0 or audience >= 900:
        acquired = "Showman"
        reason = "grande audiência ou eliminação famosa"
    elif near_death or lucky_save_this_race:
        acquired = "Medroso"
        reason = "quase morte"
    elif won:
        acquired = "Destemido"
        reason = "vitória"

    if acquired:
        h.temporary_trait = acquired
        h.temporary_trait_races = TEMPORARY_TRAIT_MAX_RACES
        h.story.append(
            f"adquiriu {acquired} por {TEMPORARY_TRAIT_MAX_RACES} corridas "
            f"após a corrida {race_no} ({reason})"
        )


def simulate_race(race_no: int, humans: List[Human], laps: int) -> Tuple[List[Dict], List[Dict]]:
    participants = [h for h in humans if h.alive]
    for h in participants:
        h.current_life = 100  # type: ignore[attr-defined]
        h.race_damage_dealt = 0  # type: ignore[attr-defined]
        h.race_kills_start = h.kills  # type: ignore[attr-defined]
        h.race_famous_kills_start = h.famous_kills  # type: ignore[attr-defined]
        h.race_lucky_saves_start = h.lucky_saves  # type: ignore[attr-defined]
        h.evaded_traps = 0  # type: ignore[attr-defined]
        # Inicializar armamento para a corrida.
        h.missiles = 1
        h.mines = 3
        h.bullets = 30
        h.weapons_used = {"missile": 0, "mine": 0, "bullets": 0}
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
        active_temporary_trait = h.temporary_trait
        survived = h.alive
        life = int(h.current_life)  # type: ignore[attr-defined]
        kills_this_race = h.kills - h.race_kills_start  # type: ignore[attr-defined]
        famous_this_race = h.famous_kills - h.race_famous_kills_start  # type: ignore[attr-defined]
        lucky_save_this_race = h.lucky_saves > h.race_lucky_saves_start  # type: ignore[attr-defined]
        near_death = survived and life <= 15
        clean_survival = survived and life >= 90 and kills_this_race == 0
        points = assign_points(h, pos, survived, life, kills_this_race, famous_this_race)
        championship_points = assign_championship_points(
            h,
            pos,
            survived,
            kills_this_race,
            famous_this_race,
        )

        # Audiência: +30% se usou muitos tiros, +50% se usou míssil, +40% se usou mina.
        weapon_bonus = 0
        if h.weapons_used["missile"] > 0:
            weapon_bonus += 0.5
        if h.weapons_used["mine"] > 0:
            weapon_bonus += 0.4
        if h.weapons_used["bullets"] > 10:
            weapon_bonus += 0.3

        audience = int(
            (h.effective("carisma") * 1.7
            + h.skills["fama"] * 2.2
            + kills_this_race * 60
            + famous_this_race * 130
            + h.total_damage_dealt * 0.12
            + (100 if near_death else 0)
            + (150 if lucky_save_this_race else 0)
            + (130 if pos == 1 and survived else 0)
            + (85 if not survived else 0)
            + random.randint(0, 95))
            * (1 + weapon_bonus)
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
                    "lucky_save": lucky_save_this_race,
                    "clean_survival": clean_survival,
                    "evaded_traps": h.evaded_traps,  # type: ignore[attr-defined]
                },
            )
            h.story.append(f"sobreviveu à corrida {race_no} em {pos}º com {life} de vida (mísseis {h.weapons_used['missile']}, minas {h.weapons_used['mine']}, tiros {h.weapons_used['bullets']})")

        if survived:
            update_temporary_trait(
                h,
                race_no,
                won=pos == 1,
                near_death=near_death,
                lucky_save_this_race=lucky_save_this_race,
                famous_kills=famous_this_race,
                audience=audience,
            )

        race_rows.append(
            {
                "corrida": race_no,
                "pos": pos,
                "nome": h.name,
                "traco": h.trait,
                "raridade": h.rarity,
                "traco_temporario": active_temporary_trait or "-",
                "proximo_traco_temporario": h.temporary_trait or "-",
                "duracao_temporaria": h.temporary_trait_races,
                "status": "VIVO" if survived else "MORTO",
                "vida": life,
                "kills": kills_this_race,
                "kill_famoso": famous_this_race,
                "pontos": points,
                "pontos_campeonato": championship_points,
                "pontos_campeonato_total": h.championship_points,
                "audiencia_M": audience,
                "voltas_vivo": laps if survived else _death_lap_from_story(h, race_no),
                "missiles_used": h.weapons_used["missile"],
                "mines_used": h.weapons_used["mine"],
                "bullets_used": h.weapons_used["bullets"],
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


def get_championship_champion(humans: List[Human]) -> Optional[Human]:
    survivors = [h for h in humans if h.alive]
    if not survivors:
        return None
    return max(
        survivors,
        key=lambda h: (
            h.championship_points,
            h.wins,
            h.podiums,
            h.kills,
            h.total_audience,
        ),
    )


def award_championship_audience_bonus(humans: List[Human]) -> Optional[Human]:
    champion = get_championship_champion(humans)
    if champion is None or champion.championship_audience_bonus > 0:
        return champion
    champion.championship_audience_bonus = CHAMPIONSHIP_AUDIENCE_BONUS
    champion.total_audience += CHAMPIONSHIP_AUDIENCE_BONUS
    champion.story.append(
        f"venceu o campeonato e recebeu {CHAMPIONSHIP_AUDIENCE_BONUS} de audiência"
    )
    return champion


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
    award_championship_audience_bonus(humans)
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
        profile = row["traco"]
        if row["traco_temporario"] != "-":
            profile += f"+{row['traco_temporario']}"
        print(
            f"{row['pos']:>2}º | {row['nome']:<18} | {profile:<22} | {row['status']:<5} | "
            f"vida {row['vida']:>3} | kills {row['kills']} | 🚀{row['missiles_used']} 💣{row['mines_used']} 🔫{row['bullets_used']} | aud {row['audiencia_M']}M"
        )


def print_final_report(humans: List[Human], logs: List[Dict], events: List[Dict]) -> None:
    alive = [h for h in humans if h.alive]
    dead = [h for h in humans if not h.alive]
    championship_champion = get_championship_champion(humans)
    sporty = sorted(humans, key=lambda h: (h.wins, h.podiums, h.kills, h.total_audience), reverse=True)
    audience = sorted(humans, key=lambda h: h.total_audience, reverse=True)
    killers = sorted(humans, key=lambda h: (h.kills, h.famous_kills, h.total_damage_dealt), reverse=True)

    print("\n==============================")
    print("RELATÓRIO FINAL - HUMAN DEATH PRIX (COM ARMAS)")
    print("==============================")
    print(f"Humanos comprados: {len(humans)}")
    print(f"Sobreviventes finais: {len(alive)}")
    print(f"Mortos transmitidos: {len(dead)}")
    total_humans = len(humans)
    survival_rate = (len(alive) / total_humans * 100) if total_humans else 0.0
    mortality_rate = (len(dead) / total_humans * 100) if total_humans else 0.0
    print(f"Taxa de sobrevivência: {survival_rate:.1f}%")
    print(f"Taxa de mortalidade: {mortality_rate:.1f}%")
    print(f"Eventos simulados por volta: {len(events)}")
    
    # Estatísticas de armas (cumulativas em todo o campeonato)
    total_missiles = sum(h.total_missiles_used for h in humans)
    total_mines = sum(h.total_mines_used for h in humans)
    total_bullets = sum(h.total_bullets_used for h in humans)
    print(f"\nARMAMENTOS USADOS (TOTAL CAMPEONATO): 🚀{total_missiles} mísseis | 💣{total_mines} minas | 🔫{total_bullets} tiros")

    if championship_champion:
        print(
            f"\nCampeão do campeonato: {championship_champion.name} "
            f"({championship_champion.championship_points} pontos, "
            f"{championship_champion.wins} vitórias, bônus de audiência "
            f"+{championship_champion.championship_audience_bonus})"
        )
    else:
        print("\nCampeão do campeonato: nenhum sobrevivente")

    if sporty:
        sport_champ, celeb, butcher = sporty[0], audience[0], killers[0]
        print(f"Campeão esportivo: {sport_champ.name} ({sport_champ.wins} vitórias, {sport_champ.podiums} pódios, {'vivo' if sport_champ.alive else 'morto - memorial'})")
        print(f"Campeão de audiência: {celeb.name} ({celeb.total_audience}M, {'vivo' if celeb.alive else 'morto'})")
        print(f"Maior assassino: {butcher.name} ({butcher.kills} kills, {butcher.famous_kills} kill(s) famoso(s))")

    print("\nFUNIL DO CAMPEONATO")
    for race_no in sorted(set(row["corrida"] for row in logs)):
        race = [x for x in logs if x["corrida"] == race_no]
        print(f"Corrida {race_no}: largaram {len(race):>2} | sobreviveram {sum(1 for x in race if x['status'] == 'VIVO'):>2}")

    print("\nTOP 10 AUDIÊNCIA")
    for i, h in enumerate(audience[:10], 1):
        temporary = f" + {h.temporary_trait} ({h.temporary_trait_races})" if h.temporary_trait else ""
        title = " CAMPEÃO" if h is championship_champion else ""
        print(f"{i:>2}. {h.name:<18} | {h.rarity:<8} | {h.trait}{temporary:<18} | {'VIVO' if h.alive else 'MORTO':<5} | {h.total_audience:>5}M | pts {h.championship_points:>3} | kills {h.kills}{title} | armas 🚀{h.total_missiles_used} 💣{h.total_mines_used} 🔫{h.total_bullets_used}")

    print("\nRELATÓRIO NARRATIVO DOS 15 MAIS RELEVANTES")
    for h in audience[:15]:
        fate = "sobreviveu para ser vendido mais caro" if h.alive else f"morreu na corrida {h.death_race} e virou conteúdo premium"
        temporary = f", temporário {h.temporary_trait} por {h.temporary_trait_races} corrida(s)" if h.temporary_trait else ""
        print(f"- {h.name} ({h.rarity}, {h.trait}{temporary}): {h.races} corridas, {h.wins} vitórias, {h.kills} kills, fama {h.skills['fama']}. Armamentos: 🚀{h.total_missiles_used} 💣{h.total_mines_used} 🔫{h.total_bullets_used}. {fate}.")


def menu() -> None:
    print("MAD EARTH - Simulador V2: Vida + Voltas + ARMAS")
    print("50 humanos largam na primeira corrida. Cada carro tem 2 mísseis, 3 minas e 30 tiros. It's only humans after all.\n")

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
