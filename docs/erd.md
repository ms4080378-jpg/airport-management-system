# Database relationships

```mermaid
erDiagram
  USERS ||--o| PASSENGERS : has_profile
  USERS ||--o| STAFF : has_profile
  USERS ||--o{ NOTIFICATIONS : receives
  FLIGHTS ||--o{ BOOKINGS : has
  PASSENGERS ||--o{ BOOKINGS : makes
  FLIGHTS o|--o{ STAFF : assigned_to
  BOOKINGS ||--o{ BAGGAGE : tracks
  USERS {
    uuid id PK
    string email UK
    string passwordHash
    string role
  }
  FLIGHTS {
    uuid id PK
    string flightNumber UK
    string departureAirport
    string destinationAirport
    timestamptz departureTime
    timestamptz arrivalTime
    string airline
    int totalSeats
    int availableSeats
    string status
  }
  PASSENGERS {
    uuid id PK
    uuid userId FK,UK
    string name
    string passportNumber UK
    string nationality
  }
  STAFF {
    uuid id PK
    uuid userId FK,UK
    string name
    string employeeId UK
    string staffRole
    uuid assignedFlightId FK
  }
  BOOKINGS {
    uuid id PK
    uuid flightId FK
    uuid passengerId FK
    int seatNumber
    timestamptz bookedAt
  }
  BAGGAGE {
    uuid id PK
    uuid bookingId FK
    string tagNumber UK
    float weightKg
    string status
    timestamptz checkedInAt
  }
  NOTIFICATIONS {
    uuid id PK
    uuid userId FK
    string type
    string message
    timestamptz createdAt
  }
```

Bookings have composite unique constraints on `(flightId, seatNumber)` and `(flightId, passengerId)`.
Deleting a flight with bookings, a passenger with bookings, or a booking with baggage is restricted.
Deleting an empty flight sets its staff assignments to null. Deleting a passenger/staff account
deletes its profile; deleting a user deletes their local notifications.

Flight airports are validated three-letter IATA codes, so routes may span multiple airports.
A separate airport registry and airport administration API are outside this implementation.
