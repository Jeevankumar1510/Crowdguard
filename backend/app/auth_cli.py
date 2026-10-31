from getpass import getpass

from app.auth import hash_password
from app.database import SessionLocal
from app.models import User


def main() -> None:
    username = input("Admin username: ").strip()
    password = getpass("Password (12+ characters): ")
    confirmation = getpass("Confirm password: ")
    if not username:
        raise SystemExit("Username cannot be empty")
    if password != confirmation:
        raise SystemExit("Passwords do not match")

    password_hash = hash_password(password)
    session = SessionLocal()
    try:
        user = session.query(User).filter(User.username == username).first()
        if user is None:
            session.add(User(username=username, password_hash=password_hash, role="admin", is_active=True))
        else:
            user.password_hash = password_hash
            user.role = "admin"
            user.is_active = True
        session.commit()
    finally:
        session.close()
    print(f"Administrator '{username}' is ready.")


if __name__ == "__main__":
    main()
