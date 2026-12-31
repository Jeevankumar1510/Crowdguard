import os

from redis import Redis
from rq import Queue, SimpleWorker, Worker

from app.config import get_settings


def main() -> None:
    settings = get_settings()
    connection = Redis.from_url(settings.redis_url)
    queues = [Queue("video-processing", connection=connection)]
    worker_type = SimpleWorker if os.name == "nt" else Worker
    worker_type(queues, connection=connection).work(with_scheduler=True)


if __name__ == "__main__":
    main()
