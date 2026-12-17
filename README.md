# THE YELLOW LINE
### AI-Powered Platform Edge Safety Monitoring System

An AI-based railway platform safety monitoring system designed to detect crowd conditions, monitor platform activity, identify potentially unsafe situations, and provide real-time insights through a dashboard.

## Project Overview

THE YELLOW LINE uses computer vision and deep learning to monitor railway platform environments. It processes video input to identify crowd activity and classify crowd density, while providing monitoring and analytical features through a web-based interface.

The system combines a Python backend, a trained YOLO-based detection model, and a React frontend.

## Key Features

- **Live Monitoring:** Video-based platform monitoring through the dashboard.
- **Crowd Detection:** AI-based detection using a trained YOLO model.
- **Crowd Density Classification:** Classification of crowd conditions into severity levels.
- **Platform Safety Monitoring:** Zone-based monitoring of platform activity.
- **Incident Management:** View and track detected incidents.
- **Predictions:** Access crowd-related predictions and insights.
- **Platform Overview:** View platform-level summaries.
- **Train Schedule:** Dashboard interface for train schedule information.
- **Admin Controls:** Administrative dashboard functionality.
- **Event Logging:** Store crowd-event information, including timestamps, camera IDs, platform numbers, severity levels, peak counts, and durations.

## Technology Stack

### Artificial Intelligence and Backend
- Python
- YOLO / Ultralytics
- OpenCV
- FastAPI
- WebSockets
- PyTorch

### Frontend
- React.js
- JavaScript
- CSS
- Recharts
- Three.js
- Framer Motion

### Data Storage
- CSV-based crowd-event logging

## System Architecture

```text
Video Input
    |
    v
YOLO-based Detection Model
    |
    v
Crowd Detection and Density Classification
    |
    v
Zone Monitoring and Event Processing
    |
    v
Python Backend (FastAPI)
    |
    +------ REST API
    |
    +------ WebSocket
    |
    v
React Dashboard (frontend_v2)
    |
    +------ Live Monitor
    +------ Predictions
    +------ Incidents
    +------ Station Overview
    +------ Train Schedule
    +------ Admin Controls
```

## Project Structure

```text
THE-YELLOW-LINE/
|
|-- backend/
|   |-- data/
|   |   |-- crowd_events.csv
|   |
|   |-- main.py
|   |-- announcer.py
|   |-- enhancer.py
|   |-- best_enhanced.pt.pt
|   |-- requirements.txt
|
|-- frontend_v2/
|   |-- public/
|   |-- src/
|   |   |-- components/
|   |   |-- pages/
|   |-- package.json
|   |-- package-lock.json
|
|-- .gitignore
|-- README.md
```

## Backend API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/videos` | GET | Lists available videos |
| `/upload` | POST | Accepts video uploads |
| `/alerts` | GET | Retrieves alerts |
| `/predictions` | GET | Retrieves predictions |
| `/platform-summary` | GET | Provides platform summaries |
| `/ws/detect` | WebSocket | Handles live detection streaming |

## Installation and Setup

### Prerequisites

- Python 3.x
- Node.js and npm
- Git

### 1. Clone the Repository

```bash
git clone YOUR_REPOSITORY_URL
cd the-yellow-line
```

### 2. Backend Setup

Open a terminal:

```bash
cd backend
python -m venv venv
```

Activate the virtual environment on Windows:

```powershell
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

python main.py

### 3. Frontend Setup

Open a second terminal:

```bash
cd frontend_v2
npm install
npm start
```

The React development server will normally be available at:

`http://localhost:3000`

The backend is configured for local development at:

`http://localhost:8000`

## Trained Model

The repository includes the final enhanced YOLO model:

`backend/best_enhanced.pt.pt`

This model was trained using video data collected for the project.

The original video recordings and demo footage are not included in this public repository.

## Dataset

The project includes a crowd-event CSV file containing operational monitoring records such as:

- Date and timestamps
- Camera identification
- Platform identification
- Crowd severity classification
- Peak crowd count
- Event duration

## Future Scope

- Improved crowd-density estimation.
- Enhanced platform-edge safety analysis.
- More robust detection under varying lighting and crowd conditions.
- Expanded real-time alerting and analytics.
- Further model evaluation using diverse railway platform scenarios.

## Project Status

Developed as a final-year B.E. Artificial Intelligence and Data Science engineering project.

---

**THE YELLOW LINE — AI for Safer Railway Platforms.**