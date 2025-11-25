# Simulation Platform API

## Core Classes

### Simulation
- `start()`
- `pause()`
- `reset()`
- `setScenario(name, config)` via objects implementing `apply(world)`
- `getWorld()`
- `getSensors()`
- `getStateVector()`

### World
- `track: Track`
- `vehicles: Vehicle[]`
- `obstacles: { x, y, r }[]`
- `addVehicle(v)`
- `update(dt)`

### Track
- `inner`, `outer`, `centerline`
- `startX`, `startY`
- `draw(ctx)`

### Vehicle
- `applyControl({ steer, throttle, brake })`
- `update(dt, track)`
- `draw(ctx)`

## Sensors
- `LidarSensor(beams, fov, range, noise)`
- `UltrasonicSensor(range, beamWidth, noise)`
- `CameraSensor(width, height, fov, downsample)`
- All implement `read(world, vehicle): Float32Array` and `drawOverlay(ctx, world, vehicle)`

## Neural Network
- `Network(inputSize, specs)` with `LayerSpec[]`
- `forward(x)`
- `trainOnce(x, target)`
- `serialize()` / `deserialize(json)`

## Reinforcement Learning
- `Environment(world)` with `reset()`, `step(action)` returning `{ reward, done }`
- `Agent(net)` with `act(state)`
- `TrainerRL(env, agent)` with `runEpisode(getState)`

## Genetic Algorithms
- `Population(templateNet, size)`
- `TrainerGA(env, mutationRate)` with `evolve(pop, getState)` returning `{ best, bestScore }`

## IO
- `downloadModel(net)`
- `uploadModel(file)`

## Simulation Parameters
- Track: width/height, track width, point count
- Vehicle: max steering rate, acceleration, braking, drag
- Sensors: ranges, FOVs, resolution, noise levels
- Training: learning rate, population size, mutation rate

## Usage Flow
1. Start the simulation
2. Choose a scenario
3. Configure the network in the editor
4. Start training with Backprop or GA
5. Monitor metrics and export/import models
