from pathlib import Path
from dataclasses import dataclass
from math import atan2, degrees

import pygame


BASE_DIR = Path(__file__).resolve().parent
TRACK_IMAGE_PATH = BASE_DIR / "assets" / "images" / "tracks" / "track-paris.png"
RACING_LINE_IMAGE_PATH = (
    BASE_DIR / "assets" / "images" / "tracks" / "track-paris-racing-line.png"
)
SPEED_MAP_IMAGE_PATH = (
    BASE_DIR / "assets" / "images" / "tracks" / "track-paris-speed-map.png"
)
OIL_PUDDLE_IMAGE_PATH = (
    BASE_DIR / "assets" / "images" / "hazards" / "oil_puddle.png"
)
YELLOW_CAR_IMAGE_PATH = (
    BASE_DIR / "assets" / "images" / "vehicles" / "mav300zx_yellow.png"
)

INITIAL_WINDOW_SIZE = (900, 900)
BACKGROUND_COLOR = (12, 10, 14)
CAR_WIDTH = 22
RACING_LINE_DOWNSCALE = 4
START_POSITION = pygame.Vector2(315, 515)
PIXELS_PER_METER = 8.0
LOOKAHEAD_DISTANCE = 700.0
LOOKAHEAD_STEP = 12.0
BRAKING_PLANNING_FACTOR = 0.75

SPEED_ZONES = {
    "Reta": ((24, 0, 255), None),
    "Curva rapida": ((0, 255, 0), 170.0),
    "Curva media": ((255, 216, 0), 120.0),
    "Curva fechada": ((255, 114, 0), 80.0),
    "Hairpin": ((255, 0, 0), 50.0),
}


@dataclass
class Vehicle:
    top_speed: float
    acceleration: float
    braking: float
    grip: float
    speed: float = 0.0
    distance: float = 0.0

    @property
    def speed_mps(self) -> float:
        return self.speed / 3.6

    def update_speed(self, target_speed: float, delta_time: float) -> str:
        target_speed = max(0.0, min(target_speed, self.top_speed))

        if self.speed < target_speed - 0.5:
            self.speed = min(
                target_speed,
                self.speed + self.acceleration * 3.6 * delta_time,
            )
            return "ACELERANDO"

        if self.speed > target_speed + 0.5:
            self.speed = max(
                target_speed,
                self.speed - self.braking * 3.6 * delta_time,
            )
            return "FREANDO"

        self.speed = target_speed
        return "MANTENDO"

# Posicoes, tamanhos e rotacoes medidos na imagem original da pista.
OIL_PUDDLES = [
    ((292, 360), 29, -8),
    ((570, 76), 35, 15),
    ((730, 278), 27, -12),
    ((535, 628), 32, 24),
    ((1040, 445), 28, -20),
    ((1105, 760), 36, 8),
    ((840, 1055), 30, 18),
    ((330, 1085), 34, -16),
]


def fit_scale(image: pygame.Surface, window_size: tuple[int, int]) -> float:
    image_width, image_height = image.get_size()
    window_width, window_height = window_size
    return min(window_width / image_width, window_height / image_height)


def scale_image(image: pygame.Surface, scale: float) -> pygame.Surface:
    image_width, image_height = image.get_size()
    scaled_size = (
        max(1, round(image_width * scale)),
        max(1, round(image_height * scale)),
    )
    return pygame.transform.smoothscale(image, scaled_size)


def prepare_oil_puddles(
    image: pygame.Surface, track_scale: float
) -> list[tuple[pygame.Surface, tuple[int, int]]]:
    puddles = []

    for position, size, angle in OIL_PUDDLES:
        scaled_size = max(1, round(size * track_scale))
        scaled_image = pygame.transform.smoothscale(
            image, (scaled_size, scaled_size)
        )
        rotated_image = pygame.transform.rotate(scaled_image, angle)
        scaled_position = (
            round(position[0] * track_scale),
            round(position[1] * track_scale),
        )
        puddles.append((rotated_image, scaled_position))

    return puddles


def prepare_car(image: pygame.Surface, track_scale: float) -> pygame.Surface:
    car_width = max(1, round(CAR_WIDTH * track_scale))
    aspect_ratio = image.get_height() / image.get_width()
    car_height = max(1, round(car_width * aspect_ratio))
    return pygame.transform.smoothscale(image, (car_width, car_height))


def pixel_neighbors(point: tuple[int, int]) -> list[tuple[int, int]]:
    x, y = point
    return [
        (x, y - 1),
        (x + 1, y - 1),
        (x + 1, y),
        (x + 1, y + 1),
        (x, y + 1),
        (x - 1, y + 1),
        (x - 1, y),
        (x - 1, y - 1),
    ]


def transition_count(neighbors: list[bool]) -> int:
    wrapped = neighbors + [neighbors[0]]
    return sum(not wrapped[index] and wrapped[index + 1] for index in range(8))


def thin_mask(pixels: set[tuple[int, int]]) -> set[tuple[int, int]]:
    pixels = set(pixels)
    changed = True

    while changed:
        changed = False

        for first_step in (True, False):
            to_remove = []

            for point in pixels:
                neighbors = [neighbor in pixels for neighbor in pixel_neighbors(point)]
                neighbor_count = sum(neighbors)
                if not 2 <= neighbor_count <= 6:
                    continue
                if transition_count(neighbors) != 1:
                    continue

                north, east, south, west = (
                    neighbors[0],
                    neighbors[2],
                    neighbors[4],
                    neighbors[6],
                )
                if first_step:
                    conditions = (
                        not (north and east and south),
                        not (east and south and west),
                    )
                else:
                    conditions = (
                        not (north and east and west),
                        not (north and south and west),
                    )

                if all(conditions):
                    to_remove.append(point)

            if to_remove:
                pixels.difference_update(to_remove)
                changed = True

    return pixels


def remove_skeleton_spurs(
    pixels: set[tuple[int, int]], passes: int = 12
) -> set[tuple[int, int]]:
    pixels = set(pixels)

    for _ in range(passes):
        endpoints = [
            point
            for point in pixels
            if sum(neighbor in pixels for neighbor in pixel_neighbors(point)) <= 1
        ]
        if not endpoints:
            break
        pixels.difference_update(endpoints)

    return pixels


def trace_skeleton(
    pixels: set[tuple[int, int]], start: tuple[int, int]
) -> list[tuple[int, int]]:
    current = min(
        pixels,
        key=lambda point: (point[0] - start[0]) ** 2
        + (point[1] - start[1]) ** 2,
    )
    first = current
    previous_direction = pygame.Vector2(0, -1)
    visited = {current}
    path = [current]

    while True:
        candidates = [
            neighbor
            for neighbor in pixel_neighbors(current)
            if neighbor in pixels
            and (neighbor not in visited or (neighbor == first and len(path) > 20))
        ]
        if not candidates:
            break

        def direction_score(candidate: tuple[int, int]) -> float:
            direction = pygame.Vector2(
                candidate[0] - current[0], candidate[1] - current[1]
            ).normalize()
            return previous_direction.dot(direction)

        next_point = max(candidates, key=direction_score)
        if next_point == first:
            break

        new_direction = pygame.Vector2(
            next_point[0] - current[0], next_point[1] - current[1]
        ).normalize()
        previous_direction = new_direction
        current = next_point
        visited.add(current)
        path.append(current)

    if len(path) < 100:
        raise ValueError("Nao foi possivel extrair uma linha de corrida fechada.")

    return path


def signed_area(path: list[pygame.Vector2]) -> float:
    return sum(
        point.x * path[(index + 1) % len(path)].y
        - path[(index + 1) % len(path)].x * point.y
        for index, point in enumerate(path)
    ) / 2


def smooth_closed_path(
    path: list[pygame.Vector2], radius: int = 6
) -> list[pygame.Vector2]:
    count = len(path)
    return [
        sum(
            (path[(index + offset) % count] for offset in range(-radius, radius + 1)),
            pygame.Vector2(),
        )
        / (radius * 2 + 1)
        for index in range(count)
    ]


def build_racing_line(image: pygame.Surface) -> list[pygame.Vector2]:
    width, height = image.get_size()
    small_size = (
        width // RACING_LINE_DOWNSCALE,
        height // RACING_LINE_DOWNSCALE,
    )
    small_image = pygame.transform.scale(image, small_size)
    mask = pygame.mask.from_surface(small_image, 127)
    pixels = {
        (x, y)
        for y in range(small_size[1])
        for x in range(small_size[0])
        if mask.get_at((x, y))
    }

    if not pixels:
        raise ValueError("A imagem da racing line nao possui pixels visiveis.")

    skeleton = remove_skeleton_spurs(thin_mask(pixels))
    start = (
        round(START_POSITION.x / RACING_LINE_DOWNSCALE),
        round(START_POSITION.y / RACING_LINE_DOWNSCALE),
    )
    traced = trace_skeleton(skeleton, start)
    path = [
        pygame.Vector2(
            (point[0] + 0.5) * RACING_LINE_DOWNSCALE,
            (point[1] + 0.5) * RACING_LINE_DOWNSCALE,
        )
        for point in traced
    ]

    # Em coordenadas de tela (Y cresce para baixo), area positiva e sentido horario.
    if signed_area(path) < 0:
        path.reverse()

    start_index = min(
        range(len(path)), key=lambda index: path[index].distance_squared_to(START_POSITION)
    )
    path = path[start_index:] + path[:start_index]
    return smooth_closed_path(path)


def build_path_lengths(
    path: list[pygame.Vector2],
) -> tuple[list[float], float]:
    lengths = [0.0]

    for index, point in enumerate(path):
        next_point = path[(index + 1) % len(path)]
        lengths.append(lengths[-1] + point.distance_to(next_point))

    return lengths, lengths[-1]


def position_on_path(
    path: list[pygame.Vector2],
    lengths: list[float],
    distance: float,
) -> tuple[pygame.Vector2, pygame.Vector2]:
    distance %= lengths[-1]

    low = 0
    high = len(path) - 1
    while low < high:
        middle = (low + high) // 2
        if lengths[middle + 1] <= distance:
            low = middle + 1
        else:
            high = middle

    index = low
    start = path[index]
    end = path[(index + 1) % len(path)]
    segment_length = lengths[index + 1] - lengths[index]
    progress = (distance - lengths[index]) / segment_length
    position = start.lerp(end, progress)
    direction = (end - start).normalize()
    return position, direction


def closest_speed_zone(color: pygame.Color) -> str:
    return min(
        SPEED_ZONES,
        key=lambda zone: sum(
            (channel - reference) ** 2
            for channel, reference in zip(color[:3], SPEED_ZONES[zone][0])
        ),
    )


def speed_zone_at(
    speed_map: pygame.Surface, position: pygame.Vector2
) -> str:
    center_x = max(0, min(speed_map.get_width() - 1, round(position.x)))
    center_y = max(0, min(speed_map.get_height() - 1, round(position.y)))
    color = speed_map.get_at((center_x, center_y))

    if color.a >= 128:
        return closest_speed_zone(color)

    for radius in (3, 6, 10, 16):
        for offset_x, offset_y in (
            (radius, 0),
            (-radius, 0),
            (0, radius),
            (0, -radius),
            (radius, radius),
            (radius, -radius),
            (-radius, radius),
            (-radius, -radius),
        ):
            x = max(0, min(speed_map.get_width() - 1, center_x + offset_x))
            y = max(0, min(speed_map.get_height() - 1, center_y + offset_y))
            color = speed_map.get_at((x, y))
            if color.a >= 128:
                return closest_speed_zone(color)

    return "Reta"


def zone_speed_limit(zone: str, vehicle: Vehicle) -> float:
    configured_limit = SPEED_ZONES[zone][1]
    if configured_limit is None:
        return vehicle.top_speed
    return min(vehicle.top_speed, configured_limit * vehicle.grip)


def calculate_target_speed(
    vehicle: Vehicle,
    speed_map: pygame.Surface,
    path: list[pygame.Vector2],
    lengths: list[float],
) -> tuple[float, str]:
    position, _ = position_on_path(path, lengths, vehicle.distance)
    current_zone = speed_zone_at(speed_map, position)
    target_speed = zone_speed_limit(current_zone, vehicle)

    lookahead = LOOKAHEAD_STEP
    while lookahead <= LOOKAHEAD_DISTANCE:
        future_position, _ = position_on_path(
            path, lengths, vehicle.distance + lookahead
        )
        future_zone = speed_zone_at(speed_map, future_position)
        future_limit_mps = zone_speed_limit(future_zone, vehicle) / 3.6
        distance_meters = lookahead / PIXELS_PER_METER
        safe_speed_mps = (
            future_limit_mps**2
            + 2
            * vehicle.braking
            * BRAKING_PLANNING_FACTOR
            * distance_meters
        ) ** 0.5
        target_speed = min(target_speed, safe_speed_mps * 3.6)
        lookahead += LOOKAHEAD_STEP

    return target_speed, current_zone


def draw_hud(
    screen: pygame.Surface,
    font: pygame.font.Font,
    vehicle: Vehicle,
    target_speed: float,
    zone: str,
    state: str,
) -> None:
    lines = [
        f"{vehicle.speed:5.1f} km/h",
        f"Alvo: {target_speed:5.1f} km/h",
        f"Zona: {zone}",
        state,
        (
            f"Acel {vehicle.acceleration:.1f} | Freio {vehicle.braking:.1f}"
            f" | Grip {vehicle.grip:.2f}"
        ),
    ]
    rendered = [font.render(line, True, (240, 240, 240)) for line in lines]
    panel_width = max(text.get_width() for text in rendered) + 24
    panel_height = sum(text.get_height() for text in rendered) + 20
    panel = pygame.Surface((panel_width, panel_height), pygame.SRCALPHA)
    panel.fill((8, 8, 12, 205))

    y = 10
    for text in rendered:
        panel.blit(text, (12, y))
        y += text.get_height()

    screen.blit(panel, (12, 12))


def main() -> None:
    pygame.init()
    pygame.display.set_caption("Mad Earth - Pista de Paris")

    screen = pygame.display.set_mode(INITIAL_WINDOW_SIZE, pygame.RESIZABLE)
    clock = pygame.time.Clock()
    font = pygame.font.Font(None, 22)

    track_image = pygame.image.load(TRACK_IMAGE_PATH).convert()
    racing_line_image = pygame.image.load(RACING_LINE_IMAGE_PATH).convert_alpha()
    speed_map_image = pygame.image.load(SPEED_MAP_IMAGE_PATH).convert_alpha()
    oil_puddle_image = pygame.image.load(OIL_PUDDLE_IMAGE_PATH).convert_alpha()
    car_image = pygame.image.load(YELLOW_CAR_IMAGE_PATH).convert_alpha()

    track_scale = fit_scale(track_image, screen.get_size())
    scaled_track = scale_image(track_image, track_scale)
    scaled_puddles = prepare_oil_puddles(oil_puddle_image, track_scale)
    scaled_car = prepare_car(car_image, track_scale)
    racing_line = build_racing_line(racing_line_image)
    path_lengths, path_length = build_path_lengths(racing_line)
    car = Vehicle(
        top_speed=230.0,
        acceleration=7.5,
        braking=12.0,
        grip=1.0,
    )
    target_speed = 0.0
    current_zone = "Reta"
    driving_state = "PARADO"
    running = True

    while running:
        delta_time = clock.tick(60) / 1000.0

        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False
            elif event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE:
                running = False
            elif event.type == pygame.VIDEORESIZE:
                track_scale = fit_scale(track_image, event.size)
                scaled_track = scale_image(track_image, track_scale)
                scaled_puddles = prepare_oil_puddles(
                    oil_puddle_image, track_scale
                )
                scaled_car = prepare_car(car_image, track_scale)

        target_speed, current_zone = calculate_target_speed(
            car, speed_map_image, racing_line, path_lengths
        )
        driving_state = car.update_speed(target_speed, delta_time)
        car.distance = (
            car.distance
            + car.speed_mps * PIXELS_PER_METER * delta_time
        ) % path_length
        car_position, car_direction = position_on_path(
            racing_line, path_lengths, car.distance
        )

        screen.fill(BACKGROUND_COLOR)

        track_rect = scaled_track.get_rect(center=screen.get_rect().center)
        screen.blit(scaled_track, track_rect)

        for puddle_image, puddle_position in scaled_puddles:
            puddle_center = (
                track_rect.left + puddle_position[0],
                track_rect.top + puddle_position[1],
            )
            puddle_rect = puddle_image.get_rect(center=puddle_center)
            screen.blit(puddle_image, puddle_rect)

        car_center = (
            track_rect.left + round(car_position.x * track_scale),
            track_rect.top + round(car_position.y * track_scale),
        )
        car_angle = -degrees(atan2(car_direction.y, car_direction.x)) - 90
        rotated_car = pygame.transform.rotate(scaled_car, car_angle)
        car_rect = rotated_car.get_rect(center=car_center)
        screen.blit(rotated_car, car_rect)

        draw_hud(
            screen,
            font,
            car,
            target_speed,
            current_zone,
            driving_state,
        )
        pygame.display.flip()

    pygame.quit()


if __name__ == "__main__":
    main()
