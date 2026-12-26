# office-canvas-ux Specification

## Purpose
Provides dense office floorplan integration alongside high-fidelity asset rendering and powerful vector canvas editing controls for enterprise layout management.

## Requirements

### Requirement: Dense Office Location Hierarchy and Seed Data
The system SHALL support and load the 3-building, 10-room corporate layout hierarchy (*HQ Tower*, *Innovation Hub*, *Logistics Center*) seeded in Docker with 30+ IT workstations and hardware assets.

#### Scenario: Loading dense office room
- **WHEN** user selects a room from the Map Explorer tree (such as *Software Engineering Open Space* or *DevOps & Primary Server Room*)
- **THEN** system loads the dense room architecture layout with all desks, partitions, sofas, and assigned IT assets.

### Requirement: High-Fidelity Canvas Workstation Rendering
The system SHALL render workstations with detailed desk pods, dual-monitor visual skins, translucent glass wall partitions, and soft ambient drop shadows.

#### Scenario: Viewing office floorplan
- **WHEN** a room map with workstation clusters and glass walls is loaded onto Konva canvas
- **THEN** system displays desk pods with dual monitor visual indicators, styled glass partitions, and drop shadows around furniture nodes.

### Requirement: Z-Index Layer Ordering Controls
The system SHALL provide Z-Index ordering actions (*Bring to Front*, *Send to Back*, *Move Up*, *Move Down*) for selected canvas elements.

#### Scenario: Reordering overlapping canvas elements
- **WHEN** user selects a canvas furniture or wall element and clicks "Bring to Front"
- **THEN** system moves the selected element to the top layer position above overlapping nodes.

### Requirement: Multi-Selection Alignment and Bulk Operations
The system SHALL support rubber-band box multi-selection, alignment operations (Align Left, Center, Right, Top, Middle, Bottom), and relative offset copy-pasting.

#### Scenario: Copying and pasting multiple selected nodes
- **WHEN** user selects multiple furniture nodes and triggers copy (`Ctrl+C`) followed by paste (`Ctrl+V`)
- **THEN** system duplicates all selected nodes shifted by a consistent offset onto the active room canvas.
